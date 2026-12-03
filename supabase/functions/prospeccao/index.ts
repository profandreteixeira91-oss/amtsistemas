import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { aiKeyStatus, analyze, inspectSite, type Messages } from "./ia.ts";

// Prospecção ativa do Control Center (/admin › Prospecção).
//
// - Busca: OpenStreetMap (Overpass, grátis, por categoria e cidade/UF) ou Google Places (Text Search, com a chave
//   própria da AMT, quando houver), e importação de lista (colada ou CSV). Guarda as empresas com telefone ou e-mail,
//   com foco nas que não têm site próprio (Instagram/Facebook/linktree não contam como site), sem repetir telefone/e-mail.
// - Primeiro contato: um envio por canal e empresa, pela fila (prospeccao_envios). O cron (a cada 5 min) manda no
//   máximo 1 WhatsApp e 1 e-mail por rodada, só com o canal ligado, nos dias/horário configurados, dentro do limite
//   diário e com intervalo aleatório entre envios (intervalo configurado × 1 a 2).
//   - WhatsApp: instância do suporte na Evolution (a mesma do /admin › WhatsApp). O número é conferido antes; a
//     mensagem enviada e as respostas aparecem na caixa do WhatsApp pelo webhook que já existe no Dojo.
//   - E-mail: conta do Gmail por SMTP (porta 465, senha de app), com link de descadastro.
// - Respostas: a cada rodada confere no WhatsApp quem respondeu (até 14 dias depois). Quem responde vira lead no
//   funil (manager_leads, origem 'prospeccao'); quem responde SAIR entra em prospeccao_optout e nunca mais recebe.
// - Inteligência comercial (ia.ts): "analisar" junta os fatos verificados (fonte + leitura do site) e pede à OpenAI a
//   análise (oportunidade alta/média/baixa, até 2 serviços recomendados) e as mensagens personalizadas (e-mail,
//   WhatsApp, follow-ups de 48 h e 5 dias). Com "exigir_personalizada", só entra na fila quem tem mensagem gerada.
// - Follow-ups (etapas 1 e 2 em prospeccao_envios): só com "followup_ativo", para quem foi contatado e não respondeu,
//   48 h e 5 dias depois do primeiro contato, com os textos gerados para a empresa; mesmos limites e horários.
// - Histórico: prospeccao_interacoes (análises, envios, contatos manuais, respostas, interesse, descadastro).
//
// Entradas:
//   pg_cron: POST { action: "cron" } com x-admin-push-secret (ADMIN_PUSH_SECRET); { action: "analisar", id } também.
//   Painel:  POST { action, ... } com o token de sessão do Control Center (admin_users ativo).
//   Público: POST { action: "sair", token } — página amtsistemas.com.br/descadastro (link dos e-mails).
//
// Segredos (npx supabase secrets set --project-ref yqxmxevphdumyuwlvppg):
//   GOOGLE_PLACES_API_KEY                 — opcional; chave do Google Cloud com a Places API (New) ativada
//   GMAIL_USER, GMAIL_APP_PASSWORD        — conta @gmail.com e a senha de app (Conta Google › Segurança › Senhas de app)
//   EVOLUTION_API_URL, EVOLUTION_API_KEY  — já usados pelo admin-monitor
//   SUPPORT_WHATSAPP_INSTANCE             — opcional; padrão amt-suporte
//   ADMIN_PUSH_SECRET                     — já usado pelo admin-push/admin-monitor
//   OPENAI_API_KEY, OPENAI_MODEL          — IA das mensagens (a chave já existe no projeto; modelo opcional)
// Deploy: npx supabase functions deploy prospeccao --project-ref yqxmxevphdumyuwlvppg --use-api --no-verify-jwt

const ALLOWED_ORIGINS = ["https://amtsistemas.com.br", "https://www.amtsistemas.com.br"];
const SITE_URL = "https://amtsistemas.com.br";
const TZ = "America/Sao_Paulo";
const TIMEOUT_MS = 20_000;
const MAX_CITIES = 30;
const REPLY_WINDOW_DAYS = 14;
const REPLY_CHECKS_PER_RUN = 12;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPTOUT_RE = /^\s*(sair|parar|pare|stop|cancelar|descadastrar|remover|n[aã]o (quero|tenho interesse))\b/i;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  return ALLOWED_ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin)
    ? { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS", vary: "origin" }
    : {};
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const db = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/* -------------------------------- Telefones -------------------------------- */

/** Dígitos com DDI 55 (ex.: 5582999998888). Mesma regra do support-inbox. */
function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("55") && digits.length >= 12 && digits.length <= 13) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits.length >= 12 ? digits : null;
}

/** Celular brasileiro (DDD + 9 + 8 dígitos): o único que costuma ter WhatsApp. */
const isMobile = (phone: string | null) => !!phone && phone.length === 13 && phone[4] === "9";

const normalizeEmail = (raw: string | null | undefined) => {
  const e = (raw ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e) ? e : null;
};

/* ------------------------------- Configuração ------------------------------- */

type Config = {
  whatsapp_ativo: boolean; email_ativo: boolean;
  limite_whatsapp_dia: number; limite_email_dia: number;
  intervalo_whatsapp_min: number; intervalo_email_min: number;
  hora_inicio: number; hora_fim: number; dias_semana: number[];
  remetente_nome: string; modelo_whatsapp: string; assunto_email: string; modelo_email: string;
  proximo_whatsapp_em: string | null; proximo_email_em: string | null;
  followup_ativo: boolean; exigir_personalizada: boolean;
};

async function loadConfig(sb: SupabaseClient): Promise<Config> {
  const { data, error } = await sb.from("prospeccao_config").select("*").eq("id", 1).maybeSingle();
  if (error || !data) throw new Error("Configuração da prospecção não encontrada.");
  return data as Config;
}

function nowParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  return { weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), hour: Number(parts.find((p) => p.type === "hour")?.value ?? 0) };
}

const inWindow = (cfg: Config, now = new Date()) => {
  const { weekday, hour } = nowParts(now);
  return (cfg.dias_semana ?? []).includes(weekday) && hour >= cfg.hora_inicio && hour < cfg.hora_fim;
};

/** Início do dia de hoje em Brasília (UTC-3, sem horário de verão). */
function startOfTodayBR(now = new Date()): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
  return new Date(`${day}T00:00:00-03:00`).toISOString();
}

/* --------------------------------- Modelos --------------------------------- */

type Empresa = {
  id: string; nome: string; categoria: string | null; cidade: string | null; uf: string | null;
  telefone: string | null; whatsapp: string | null; email: string | null; status: string;
  sistema_id: string | null; endereco: string | null; google_maps_url: string | null; lead_id: string | null;
  avaliacao: number | null; total_avaliacoes: number | null; rede_social: string | null;
  website: string | null; tem_site: boolean; origem_dados: string | null; mensagens: Messages | null;
  primeiro_contato_em: string | null;
};

const EMPRESA_COLUMNS =
  "id, nome, categoria, cidade, uf, telefone, whatsapp, email, status, sistema_id, endereco, google_maps_url, lead_id, avaliacao, total_avaliacoes, rede_social, website, tem_site, origem_dados, mensagens, primeiro_contato_em";

/** Situações em que a empresa não recebe mais nada automático. */
const CLOSED_STATUSES = ["descartada", "optout", "respondeu", "interessado", "sem_interesse"];

async function logInteraction(sb: SupabaseClient, empresaId: string, tipo: string, descricao: string | null, canal: string | null = null, userId: string | null = null) {
  const { error } = await sb.from("prospeccao_interacoes").insert({ empresa_id: empresaId, tipo, canal, descricao: descricao?.slice(0, 2000) ?? null, criado_por: userId });
  if (error) console.error("prospeccao: histórico", error.message);
}

function fill(template: string, e: Pick<Empresa, "nome" | "cidade" | "uf" | "categoria">, sistema: string | null): string {
  const vars: Record<string, string> = {
    empresa: e.nome,
    cidade: e.cidade ?? "sua cidade",
    uf: e.uf ?? "",
    categoria: (e.categoria ?? "").toLowerCase() || "negócio",
    sistema: sistema ?? "AMT Sistemas",
  };
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m)).trim();
}

async function sistemaNome(sb: SupabaseClient, id: string | null): Promise<string | null> {
  if (!id) return null;
  const { data } = await sb.from("manager_sistemas").select("nome").eq("id", id).maybeSingle();
  return (data?.nome as string | undefined) ?? null;
}

const SOCIAL_RE = /(instagram\.com|facebook\.com|fb\.com|linktr\.ee|wa\.me|whatsapp\.com|linkedin\.com|tiktok\.com|youtube\.com|google\.com|business\.site|goo\.gl|bit\.ly|ifood\.com\.br|beacons\.ai)/i;

/** "Cidade/UF" ou "Cidade - UF". */
function parseCity(raw: string): { cidade: string; uf: string | null } | null {
  const m = /^(.+?)\s*(?:\/|-|,)\s*([A-Za-z]{2})$/.exec(raw.trim());
  if (m) return { cidade: m[1].trim(), uf: m[2].toUpperCase() };
  return raw.trim().length >= 2 ? { cidade: raw.trim(), uf: null } : null;
}

type City = { cidade: string; uf: string | null };

/** Empresa vinda de qualquer fonte (Google, OpenStreetMap ou lista importada), antes de gravar. */
type Candidate = {
  /** Identificador único da fonte: id do Google, "osm:node/123" ou "lista:tel:55..." */
  key: string;
  nome: string;
  categoria: string | null;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  whatsapp?: string | null;
  email: string | null;
  site: string | null;
  social: string | null;
  mapsUrl: string | null;
  avaliacao?: number | null;
  totalAvaliacoes?: number | null;
};

type Counters = { encontradas: number; novas: number; com_site: number; duplicadas: number; sem_telefone: number };
const zeroCount = (): Counters => ({ encontradas: 0, novas: 0, com_site: 0, duplicadas: 0, sem_telefone: 0 });

/**
 * Grava as empresas: separa quem tem site próprio, exige telefone ou e-mail e não repete empresa já existente
 * (mesmo identificador da fonte ou o mesmo telefone/e-mail vindo de outra fonte).
 */
async function saveCandidates(
  sb: SupabaseClient, buscaId: string, list: Candidate[], opts: { somenteSemSite: boolean; sistemaId: string | null; origem: string }, count: Counters,
) {
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const c of list) {
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    count.encontradas++;
    const site = c.site && !SOCIAL_RE.test(c.site) ? c.site : null;
    const social = c.social ?? (c.site && SOCIAL_RE.test(c.site) ? c.site : null);
    if (site) {
      count.com_site++;
      if (opts.somenteSemSite) continue;
    }
    const telefone = normalizePhone(c.telefone);
    const whatsapp = normalizePhone(c.whatsapp) ?? (isMobile(telefone) ? telefone : null);
    const email = normalizeEmail(c.email);
    if (!telefone && !whatsapp && !email) {
      count.sem_telefone++;
      continue;
    }
    rows.push({
      busca_id: buscaId, sistema_id: opts.sistemaId, origem_dados: opts.origem, google_place_id: c.key, nome: c.nome.slice(0, 200), categoria: c.categoria,
      endereco: c.endereco, cidade: c.cidade, uf: c.uf, telefone: telefone ?? whatsapp, whatsapp, email,
      website: site, rede_social: social, tem_site: !!site, google_maps_url: c.mapsUrl,
      avaliacao: c.avaliacao ?? null, total_avaliacoes: c.totalAvaliacoes ?? null,
    });
  }
  if (!rows.length) return;

  // Mesmo telefone ou e-mail já na lista (de outra fonte ou busca): não duplica.
  const phones = [...new Set(rows.flatMap((r) => [r.telefone, r.whatsapp]).filter(Boolean) as string[])];
  const emails = [...new Set(rows.map((r) => r.email).filter(Boolean) as string[])];
  const known = new Set<string>();
  for (let i = 0; i < phones.length; i += 200) {
    const part = phones.slice(i, i + 200);
    const [{ data: a }, { data: b }] = await Promise.all([
      sb.from("prospeccao_empresas").select("telefone").in("telefone", part),
      sb.from("prospeccao_empresas").select("whatsapp").in("whatsapp", part),
    ]);
    for (const r of a ?? []) known.add(r.telefone);
    for (const r of b ?? []) known.add(r.whatsapp);
  }
  for (let i = 0; i < emails.length; i += 200) {
    const { data } = await sb.from("prospeccao_empresas").select("email").in("email", emails.slice(i, i + 200));
    for (const r of data ?? []) known.add(r.email);
  }
  const fresh = rows.filter((r) => ![r.telefone, r.whatsapp, r.email].some((v) => v && known.has(v as string)));
  count.duplicadas += rows.length - fresh.length;
  for (let i = 0; i < fresh.length; i += 200) {
    const part = fresh.slice(i, i + 200);
    const { data: inserted, error } = await sb.from("prospeccao_empresas")
      .upsert(part, { onConflict: "google_place_id", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(error.message);
    count.novas += inserted?.length ?? 0;
    count.duplicadas += part.length - (inserted?.length ?? 0);
  }
}

/* ------------------------------- Google Places ------------------------------- */

type Place = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  businessStatus?: string;
  primaryTypeDisplayName?: { text?: string };
};

const FIELD_MASK = [
  "places.id", "places.displayName", "places.formattedAddress", "places.nationalPhoneNumber", "places.internationalPhoneNumber",
  "places.websiteUri", "places.rating", "places.userRatingCount", "places.googleMapsUri", "places.businessStatus",
  "places.primaryTypeDisplayName", "nextPageToken",
].join(",");

async function placesSearch(textQuery: string, pageToken?: string): Promise<{ places: Place[]; next: string | null }> {
  const key = Deno.env.get("GOOGLE_PLACES_API_KEY") ?? "";
  if (!key) throw new HttpError(503, "Busca no Google não configurada (segredo GOOGLE_PLACES_API_KEY). Use o OpenStreetMap.");
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify({ textQuery, languageCode: "pt-BR", regionCode: "BR", pageSize: 20, ...(pageToken ? { pageToken } : {}) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => ({}))) as { places?: Place[]; nextPageToken?: string; error?: { message?: string } };
  if (!res.ok) throw new HttpError(502, `Google Places: ${body.error?.message ?? `HTTP ${res.status}`}`.slice(0, 300));
  return { places: body.places ?? [], next: body.nextPageToken ?? null };
}

async function googleCity(termo: string, c: City, pages: number): Promise<Candidate[]> {
  const out: Candidate[] = [];
  let token: string | undefined;
  for (let page = 0; page < pages; page++) {
    const { places, next } = await placesSearch(`${termo} em ${c.cidade}${c.uf ? ` ${c.uf}` : ""}`, token);
    for (const p of places) {
      if (!p.id || (p.businessStatus && p.businessStatus !== "OPERATIONAL")) continue;
      out.push({
        key: p.id, nome: p.displayName?.text ?? "Sem nome", categoria: p.primaryTypeDisplayName?.text ?? null,
        endereco: p.formattedAddress ?? null, cidade: c.cidade, uf: c.uf,
        telefone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null, email: null,
        site: p.websiteUri ?? null, social: null, mapsUrl: p.googleMapsUri ?? null,
        avaliacao: p.rating ?? null, totalAvaliacoes: p.userRatingCount ?? null,
      });
    }
    if (!next) break;
    token = next;
  }
  return out;
}

/* ------------------------------- OpenStreetMap ------------------------------- */

// Busca grátis (Overpass API, sem chave). Cobertura menor que a do Google: muitos negócios pequenos não estão no
// mapa ou estão sem telefone, e a ausência do site no mapa não garante que a empresa não tenha um.
const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const OSM_MAX_CITIES = 10;
const OSM_MAX_PER_CITY = 400;

/** Categorias → filtros de etiquetas do OpenStreetMap (manter as chaves iguais a OSM_CATEGORIES no painel). */
const OSM_CATEGORIES: Record<string, { label: string; filters: string[] }> = {
  artes_marciais: { label: "Artes marciais e lutas", filters: ['["sport"~"martial_arts|judo|karate|taekwondo|jiu|bjj|boxing|muay|kickboxing|mma|capoeira|wrestling|kung_fu"]', '["amenity"="dojo"]', '["leisure"="sports_centre"]["name"~"jiu|jitsu|judô|judo|karat|muay|luta|fight|boxe|taekwon|dojo|kung|mma",i]'] },
  academias: { label: "Academias e estúdios", filters: ['["leisure"="fitness_centre"]', '["leisure"="sports_centre"]["sport"~"fitness|yoga|pilates|crossfit"]'] },
  beleza: { label: "Salões, barbearias e estética", filters: ['["shop"~"^(hairdresser|beauty|cosmetics|massage|tattoo)$"]'] },
  pet: { label: "Pet shops e veterinárias", filters: ['["shop"="pet"]', '["amenity"="veterinary"]', '["shop"="pet_grooming"]'] },
  alimentacao: { label: "Restaurantes, lanchonetes e cafés", filters: ['["amenity"~"^(restaurant|fast_food|cafe|bar|pub|ice_cream)$"]'] },
  padarias: { label: "Padarias, mercados e açougues", filters: ['["shop"~"^(bakery|supermarket|convenience|butcher|greengrocer|deli|confectionery)$"]'] },
  saude: { label: "Clínicas, dentistas e saúde", filters: ['["amenity"~"^(clinic|dentist|doctors)$"]', '["healthcare"~"^(physiotherapist|psychotherapist|alternative|optometrist|podiatrist|speech_therapist|nutrition_counselling)$"]'] },
  hospedagem: { label: "Pousadas e hotéis", filters: ['["tourism"~"^(guest_house|hotel|hostel|motel|apartment)$"]'] },
  automotivo: { label: "Oficinas e autopeças", filters: ['["shop"~"^(car_repair|motorcycle_repair|tyres|car_parts|motorcycle)$"]', '["amenity"="car_wash"]'] },
  lojas: { label: "Lojas de roupas e calçados", filters: ['["shop"~"^(clothes|shoes|boutique|fashion_accessories|sports)$"]'] },
  servicos: { label: "Escolas, cursos e serviços", filters: ['["amenity"~"^(school|language_school|music_school|driving_school|prep_school|training)$"]', '["office"~"^(accountant|lawyer|estate_agent|insurance)$"]'] },
};

const quoteOsm = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function osmQuery(c: City, categoria: string | null, nome: string | null): string {
  const area = c.uf
    ? `area["ISO3166-2"="BR-${c.uf}"]->.uf;\nrel["boundary"="administrative"]["admin_level"="8"]["name"="${quoteOsm(c.cidade)}"](area.uf);`
    : `area["ISO3166-1"="BR"]["admin_level"="2"]->.uf;\nrel["boundary"="administrative"]["admin_level"="8"]["name"="${quoteOsm(c.cidade)}"](area.uf);`;
  const nameFilter = nome ? `["name"~"${quoteOsm(escapeRegex(nome))}",i]` : "";
  const filters = categoria
    ? OSM_CATEGORIES[categoria].filters.map((f) => `${f}${nameFilter}`)
    : ["shop", "amenity", "leisure", "craft", "office", "tourism", "healthcare"].map((k) => `["${k}"]${nameFilter}`);
  return `[out:json][timeout:60];\n${area}\nmap_to_area->.c;\n(\n${filters.map((f) => `  nwr${f}(area.c);`).join("\n")}\n);\nout center tags ${OSM_MAX_PER_CITY};`;
}

/**
 * Os servidores públicos do Overpass vivem lotados (502/504 na hora): tenta cada um e, se todos recusarem rápido,
 * faz mais uma rodada depois de alguns segundos.
 */
async function overpass(query: string): Promise<any[]> {
  let last = "OpenStreetMap indisponível.";
  const started = Date.now();
  for (let round = 0; round < 2; round++) {
    if (round > 0) {
      if (Date.now() - started > 20_000) break;
      await new Promise((r) => setTimeout(r, 4000));
    }
    for (const url of OVERPASS_URLS) {
      // Limite da função: não começa outra tentativa depois de 80 s.
      if (Date.now() - started > 80_000) break;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "AMT-Sistemas-Prospeccao/1.0 (+https://amtsistemas.com.br)" },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(45_000),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as { elements?: any[] } | null;
          if (data) return data.elements ?? [];
          last = "OpenStreetMap devolveu uma resposta inválida.";
          continue;
        }
        await res.body?.cancel();
        last = [429, 502, 503, 504].includes(res.status)
          ? "Os servidores gratuitos do OpenStreetMap estão ocupados agora. Tente de novo em alguns minutos."
          : `OpenStreetMap: HTTP ${res.status}`;
      } catch (err) {
        last = (err as Error)?.name === "TimeoutError" ? "OpenStreetMap demorou demais. Tente de novo ou com menos cidades." : String((err as Error)?.message ?? err);
      }
    }
  }
  throw new HttpError(502, last);
}

const OSM_KIND: Record<string, string> = {
  hairdresser: "Cabeleireiro/barbearia", beauty: "Estética", fitness_centre: "Academia", sports_centre: "Centro esportivo",
  dojo: "Dojo", pet: "Pet shop", veterinary: "Veterinária", restaurant: "Restaurante", fast_food: "Lanchonete", cafe: "Café",
  bar: "Bar", bakery: "Padaria", supermarket: "Mercado", convenience: "Conveniência", clinic: "Clínica", dentist: "Dentista",
  doctors: "Consultório", guest_house: "Pousada", hotel: "Hotel", hostel: "Hostel", car_repair: "Oficina", clothes: "Loja de roupas",
};

async function osmCity(c: City, categoria: string | null, nome: string | null): Promise<Candidate[]> {
  const elements = await overpass(osmQuery(c, categoria, nome));
  const out: Candidate[] = [];
  for (const el of elements) {
    const t = (el.tags ?? {}) as Record<string, string>;
    if (!t.name || t.disused === "yes" || t["disused:shop"] || t["disused:amenity"]) continue;
    const kind = t.shop ?? t.amenity ?? t.leisure ?? t.tourism ?? t.healthcare ?? t.office ?? t.craft ?? null;
    const sport = t.sport ? ` · ${t.sport.replace(/_/g, " ")}` : "";
    const street = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(", ");
    const insta = t["contact:instagram"] ?? t.instagram ?? null;
    out.push({
      key: `osm:${el.type}/${el.id}`,
      nome: t.name,
      categoria: kind ? `${OSM_KIND[kind] ?? kind.replace(/_/g, " ")}${sport}` : null,
      endereco: [street, t["addr:suburb"], t["addr:city"] ?? c.cidade].filter(Boolean).join(" · ") || null,
      cidade: c.cidade, uf: c.uf,
      telefone: (t.phone ?? t["contact:phone"] ?? t["contact:mobile"] ?? t.mobile ?? "").split(/[;,]/)[0] || null,
      whatsapp: (t["contact:whatsapp"] ?? t.whatsapp ?? "").split(/[;,]/)[0] || null,
      email: t.email ?? t["contact:email"] ?? null,
      site: t.website ?? t["contact:website"] ?? t.url ?? null,
      social: insta ? (insta.startsWith("http") ? insta : `https://instagram.com/${insta.replace(/^@/, "")}`) : (t["contact:facebook"] ?? t.facebook ?? null),
      mapsUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    });
  }
  return out;
}

/* --------------------------------- Buscas --------------------------------- */

async function search(sb: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const fonte = body.fonte === "google" ? "google" : "osm";
  const categoria = typeof body.categoria === "string" && body.categoria in OSM_CATEGORIES ? body.categoria : null;
  const termo = str(body.termo, 120);
  if (fonte === "google" && termo.length < 3) throw new HttpError(400, "Informe o tipo de negócio (ex.: barbearia, academia de jiu-jitsu).");
  if (fonte === "osm" && !categoria && termo.length < 3) throw new HttpError(400, "Escolha uma categoria ou digite parte do nome.");
  const maxCities = fonte === "osm" ? OSM_MAX_CITIES : MAX_CITIES;
  const cidades = (Array.isArray(body.cidades) ? body.cidades : [])
    .map((c) => parseCity(String(c ?? "")))
    .filter((c): c is City => !!c)
    .slice(0, maxCities);
  if (!cidades.length) throw new HttpError(400, "Informe ao menos uma cidade (ex.: Campinas/SP).");
  const opts = {
    somenteSemSite: body.somente_sem_site !== false,
    sistemaId: typeof body.sistema_id === "string" && UUID_RE.test(body.sistema_id) ? body.sistema_id : null,
    origem: fonte === "google" ? "Google Maps" : "OpenStreetMap",
  };
  const label = fonte === "osm"
    ? `[OpenStreetMap] ${[categoria && OSM_CATEGORIES[categoria].label, termo && `nome: ${termo}`].filter(Boolean).join(" · ")}`
    : termo;

  const { data: busca, error } = await sb.from("prospeccao_buscas").insert({
    termo: label, cidades: cidades.map((c) => (c.uf ? `${c.cidade}/${c.uf}` : c.cidade)), sistema_id: opts.sistemaId,
    somente_sem_site: opts.somenteSemSite, criado_por: userId,
  }).select("id").single();
  if (error || !busca) throw new Error(error?.message ?? "Não foi possível registrar a busca.");

  const count = zeroCount();
  const started = Date.now();
  let failure: string | null = null;
  let feitas = 0;
  try {
    for (const c of cidades) {
      // Deixa folga para gravar o resultado antes do limite de tempo da função.
      if (Date.now() - started > 100_000) {
        failure = `Tempo esgotado: ${feitas} de ${cidades.length} cidades. Busque as restantes em seguida.`;
        break;
      }
      const list = fonte === "google"
        ? await googleCity(termo, c, cidades.length <= 3 ? 3 : 1)
        : await osmCity(c, categoria, termo || null);
      await saveCandidates(sb, busca.id, list, opts, count);
      feitas++;
    }
  } catch (err) {
    failure = err instanceof Error ? err.message : String(err);
  }
  await sb.from("prospeccao_buscas").update({
    ...count, status: failure && !feitas ? "erro" : "concluida", erro: failure, finished_at: new Date().toISOString(),
  }).eq("id", busca.id);
  if (failure && count.encontradas === 0 && !feitas) throw new HttpError(502, failure);
  return { busca_id: busca.id, ...count, erro: failure };
}

/** Lista colada ou planilha (CSV) do painel: até 2.000 linhas já separadas em colunas. */
async function importList(sb: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const rows = (Array.isArray(body.linhas) ? body.linhas : []).slice(0, 2000) as Record<string, unknown>[];
  if (!rows.length) throw new HttpError(400, "Nenhuma linha para importar.");
  const origem = str(body.origem, 80) || "lista importada";
  const opts = {
    somenteSemSite: false,
    sistemaId: typeof body.sistema_id === "string" && UUID_RE.test(body.sistema_id) ? body.sistema_id : null,
    origem: `Lista importada · ${origem}`,
  };
  const list: Candidate[] = [];
  for (const r of rows) {
    const nome = str(r.nome, 200);
    if (nome.length < 2) continue;
    const telefone = normalizePhone(str(r.telefone, 40));
    const whatsapp = normalizePhone(str(r.whatsapp, 40));
    const email = normalizeEmail(str(r.email, 200));
    const city = parseCity(str(r.cidade, 120) + (str(r.uf, 2) ? `/${str(r.uf, 2)}` : ""));
    const id = (whatsapp ?? telefone) ? `tel:${whatsapp ?? telefone}` : email ? `email:${email}` : `nome:${nome.toLowerCase()}|${city?.cidade.toLowerCase() ?? ""}`;
    const site = str(r.site, 300) || null;
    const insta = str(r.instagram, 200);
    list.push({
      key: `lista:${id}`, nome, categoria: str(r.categoria, 120) || null, endereco: str(r.endereco, 300) || null,
      cidade: city?.cidade ?? null, uf: city?.uf ?? null, telefone, whatsapp, email,
      site, social: insta ? (insta.startsWith("http") ? insta : `https://instagram.com/${insta.replace(/^@/, "")}`) : null,
      mapsUrl: null,
    });
  }
  const { data: busca, error } = await sb.from("prospeccao_buscas").insert({
    termo: `[Importação] ${origem}`, cidades: [...new Set(list.map((c) => (c.uf ? `${c.cidade}/${c.uf}` : c.cidade)).filter(Boolean) as string[])].slice(0, 50),
    sistema_id: opts.sistemaId, somente_sem_site: false, criado_por: userId,
  }).select("id").single();
  if (error || !busca) throw new Error(error?.message ?? "Não foi possível registrar a importação.");
  const count = zeroCount();
  await saveCandidates(sb, busca.id, list, opts, count);
  await sb.from("prospeccao_buscas").update({ ...count, status: "concluida", finished_at: new Date().toISOString() }).eq("id", busca.id);
  return { busca_id: busca.id, ...count, ignoradas: rows.length - list.length };
}

/* ---------------------------------- Fila ---------------------------------- */

async function optedOut(sb: SupabaseClient, canal: "whatsapp" | "email", destino: string | null): Promise<boolean> {
  if (!destino) return false;
  const { data } = await sb.from("prospeccao_optout").select("id").eq("canal", canal).eq("destino", destino).maybeSingle();
  return !!data;
}

async function enqueue(sb: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter((id) => UUID_RE.test(id)).slice(0, 500);
  const canais = (Array.isArray(body.canais) ? body.canais : []).filter((c): c is "whatsapp" | "email" => c === "whatsapp" || c === "email");
  if (!ids.length) throw new HttpError(400, "Selecione as empresas.");
  if (!canais.length) throw new HttpError(400, "Escolha WhatsApp e/ou e-mail.");
  const { data: empresas, error } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).in("id", ids);
  if (error) throw new Error(error.message);
  const cfg = await loadConfig(sb);
  const result = { na_fila: 0, sem_contato: 0, ja_enviado: 0, bloqueadas: 0, sem_mensagem: 0 };
  for (const e of (empresas ?? []) as Empresa[]) {
    if (CLOSED_STATUSES.includes(e.status)) {
      result.bloqueadas++;
      continue;
    }
    // Sem mensagem personalizada (análise da IA) não entra na fila, quando a configuração exige.
    if (cfg.exigir_personalizada && !e.mensagens?.whatsapp) {
      result.sem_mensagem++;
      continue;
    }
    let queued = false;
    for (const canal of canais) {
      const destino = canal === "whatsapp" ? e.whatsapp : normalizeEmail(e.email);
      if (!destino) {
        result.sem_contato++;
        continue;
      }
      if (await optedOut(sb, canal, destino)) {
        result.bloqueadas++;
        continue;
      }
      const { data: row } = await sb.from("prospeccao_envios")
        .upsert({ empresa_id: e.id, canal, etapa: 0, destino, criado_por: userId }, { onConflict: "empresa_id,canal,etapa", ignoreDuplicates: true })
        .select("id");
      if (row?.length) {
        result.na_fila++;
        queued = true;
      } else {
        // Já houve envio nesse canal: só volta para a fila se foi cancelado ou deu erro (nunca o que já saiu).
        const { data: again } = await sb.from("prospeccao_envios")
          .update({ status: "fila", destino, erro: null, criado_por: userId, created_at: new Date().toISOString() })
          .eq("empresa_id", e.id).eq("canal", canal).eq("etapa", 0).in("status", ["cancelado", "erro"]).select("id");
        if (again?.length) {
          result.na_fila++;
          queued = true;
        } else result.ja_enviado++;
      }
    }
    if (queued && e.status === "nova") await sb.from("prospeccao_empresas").update({ status: "na_fila" }).eq("id", e.id);
  }
  return result;
}

/* ------------------------------ Evolution API ------------------------------ */

function evolutionConfig() {
  const url = (Deno.env.get("EVOLUTION_API_URL") ?? "").trim().replace(/\/+$/, "");
  const key = (Deno.env.get("EVOLUTION_API_KEY") ?? "").trim();
  const instance = (Deno.env.get("SUPPORT_WHATSAPP_INSTANCE") ?? "").trim() || "amt-suporte";
  return url && key ? { url, key, instance } : null;
}

async function evo<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const cfg = evolutionConfig();
  if (!cfg) throw new HttpError(503, "WhatsApp não configurado (EVOLUTION_API_URL / EVOLUTION_API_KEY).");
  const res = await fetch(cfg.url + path, {
    method,
    headers: { apikey: cfg.key, "content-type": "application/json", accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text.slice(0, 300) };
  }
  if (!res.ok) {
    const raw = data?.response?.message ?? data?.message ?? data?.error ?? `HTTP ${res.status}`;
    throw new HttpError(502, `WhatsApp: ${Array.isArray(raw) ? raw.map((r) => (typeof r === "string" ? r : JSON.stringify(r))).join("; ") : String(raw)}`.slice(0, 300));
  }
  return data as T;
}

const enc = encodeURIComponent;

async function whatsappConnected(): Promise<boolean> {
  const cfg = evolutionConfig();
  if (!cfg) return false;
  try {
    const res = await evo<any>("GET", `/instance/connectionState/${enc(cfg.instance)}`);
    return String(res?.instance?.state ?? res?.state ?? "").toLowerCase() === "open";
  } catch {
    return false;
  }
}

/** Confere se o número tem WhatsApp e devolve o identificador (jid) usado no envio. */
async function whatsappJid(phone: string): Promise<string | null> {
  const cfg = evolutionConfig()!;
  const check = await evo<any>("POST", `/chat/whatsappNumbers/${enc(cfg.instance)}`, { numbers: [phone] });
  const found = (Array.isArray(check) ? check : []).find((r: any) => r?.exists);
  return found ? String(found.jid ?? `${phone}@s.whatsapp.net`) : null;
}

async function sendWhatsapp(phone: string, text: string): Promise<{ id: string | null; jid: string | null }> {
  const cfg = evolutionConfig()!;
  const res = await evo<any>("POST", `/message/sendText/${enc(cfg.instance)}`, { number: phone, text, delay: 1500 });
  return { id: res?.key?.id ?? null, jid: res?.key?.remoteJid ?? null };
}

/* --------------------------------- E-mail --------------------------------- */

function gmailConfig() {
  const user = (Deno.env.get("GMAIL_USER") ?? "").trim();
  const pass = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s+/g, "");
  return user && pass ? { user, pass } : null;
}

async function hmac(value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`prospeccao-sair:${value}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

const unsubscribeUrl = async (envioId: string) => `${SITE_URL}/descadastro?t=${envioId}.${await hmac(envioId)}`;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function emailHtml(text: string, unsubscribe: string, empresa: string): string {
  const linked = escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#2563eb">${u}</a>`).replace(/\n/g, "<br>");
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;font-size:15px;line-height:1.55">${linked}</div>
<p style="max-width:560px;margin:16px auto 0;font-size:12px;color:#64748b;line-height:1.5">Você recebeu esta mensagem porque encontramos ${escapeHtml(empresa)} no Google Maps. Se não quiser receber novos contatos da AMT Sistemas, <a href="${unsubscribe}" style="color:#64748b">clique aqui</a>.</p>
</body></html>`;
}

async function sendEmail(to: string, subject: string, text: string, opts: { fromName: string; unsubscribe: string | null; empresa: string }) {
  const gmail = gmailConfig();
  if (!gmail) throw new HttpError(503, "E-mail não configurado (segredos GMAIL_USER / GMAIL_APP_PASSWORD).");
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: gmail.user, pass: gmail.pass } });
  const footer = opts.unsubscribe ? `\n\n—\nPara não receber novos contatos da AMT Sistemas: ${opts.unsubscribe}` : "";
  const info = await transport.sendMail({
    from: { name: opts.fromName, address: gmail.user },
    to,
    replyTo: gmail.user,
    subject,
    text: text + footer,
    html: emailHtml(text, opts.unsubscribe ?? SITE_URL, opts.empresa),
    headers: opts.unsubscribe ? { "List-Unsubscribe": `<${opts.unsubscribe}>, <mailto:${gmail.user}?subject=SAIR>` } : {},
  });
  return String(info?.messageId ?? "") || null;
}

/* ------------------------------ Funil (leads) ------------------------------ */

async function toLead(sb: SupabaseClient, e: Empresa, nota: string, status = "contatado"): Promise<string | null> {
  if (e.lead_id) {
    const { data: lead } = await sb.from("manager_leads").select("observacoes, status").eq("id", e.lead_id).maybeSingle();
    if (lead) {
      const patch: Record<string, unknown> = { observacoes: [lead.observacoes, nota].filter(Boolean).join("\n\n") };
      // Só avança a etapa (contatado → qualificado), nunca volta.
      if (status === "qualificado" && ["novo", "contatado"].includes(lead.status)) patch.status = "qualificado";
      await sb.from("manager_leads").update(patch).eq("id", e.lead_id);
      return e.lead_id;
    }
  }
  const observacoes = [
    `Prospecção ativa (${e.origem_dados ?? "mapa"}): ${[e.categoria, e.cidade && `${e.cidade}${e.uf ? `/${e.uf}` : ""}`].filter(Boolean).join(" · ")}`,
    e.endereco && `Endereço: ${e.endereco}`,
    e.website && `Site: ${e.website}`,
    e.rede_social && `Rede social: ${e.rede_social}`,
    e.google_maps_url && `Mapa: ${e.google_maps_url}`,
    e.avaliacao != null && `Avaliação no Google: ${e.avaliacao} (${e.total_avaliacoes ?? 0} avaliações)`,
    nota,
  ].filter(Boolean).join("\n");
  const { data, error } = await sb.from("manager_leads").insert({
    nome: e.nome, empresa: e.nome, email: normalizeEmail(e.email), telefone: e.whatsapp ?? e.telefone,
    origem: "prospeccao", status, sistema_interesse_id: e.sistema_id, observacoes, canal_ref: `prospeccao:${e.id}`,
  }).select("id").single();
  if (error) {
    console.error("prospeccao: lead não criado", error.message);
    return null;
  }
  return data.id as string;
}

const cancelQueue = (sb: SupabaseClient, empresaId: string, motivo: string) =>
  sb.from("prospeccao_envios").update({ status: "cancelado", erro: motivo }).eq("empresa_id", empresaId).eq("status", "fila");

async function markReplied(sb: SupabaseClient, e: Empresa, canal: string, texto: string | null, userId: string | null = null) {
  const nota = `Respondeu à prospecção por ${canal} em ${new Date().toLocaleString("pt-BR", { timeZone: TZ })}${texto ? `:\n“${texto.slice(0, 500)}”` : "."}`;
  const leadId = await toLead(sb, e, nota);
  await sb.from("prospeccao_empresas").update({ status: "respondeu", respondeu_em: new Date().toISOString(), lead_id: leadId }).eq("id", e.id);
  await cancelQueue(sb, e.id, "Empresa respondeu");
  await logInteraction(sb, e.id, "resposta", texto ? `“${texto.slice(0, 500)}”` : null, channelKey(canal), userId);
  return leadId;
}

async function markOptout(sb: SupabaseClient, e: Pick<Empresa, "id" | "whatsapp" | "email">, motivo: string, userId: string | null = null) {
  const rows: Array<{ canal: string; destino: string; motivo: string }> = [];
  if (e.whatsapp) rows.push({ canal: "whatsapp", destino: e.whatsapp, motivo });
  const email = normalizeEmail(e.email);
  if (email) rows.push({ canal: "email", destino: email, motivo });
  if (rows.length) await sb.from("prospeccao_optout").upsert(rows, { onConflict: "canal,destino", ignoreDuplicates: true });
  await sb.from("prospeccao_empresas").update({ status: "optout" }).eq("id", e.id);
  await cancelQueue(sb, e.id, "Pediu para não receber contato");
  await logInteraction(sb, e.id, "optout", motivo, null, userId);
}

/** "WhatsApp", "e-mail", "telefone"... → canal do histórico. */
function channelKey(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").toLowerCase();
  if (s.includes("whats")) return "whatsapp";
  if (s.includes("mail")) return "email";
  if (s.includes("telefone") || s.includes("liga")) return "telefone";
  if (s.includes("presencial") || s.includes("visita")) return "presencial";
  return s ? "outro" : null;
}

/* --------------------------------- Rodada --------------------------------- */

type Envio = { id: string; empresa_id: string; canal: "whatsapp" | "email"; etapa: number; destino: string | null; enviado_em: string | null; remote_jid: string | null };

const ETAPA_LABEL = ["Primeiro contato", "Follow-up de 48 h", "Follow-up de 5 dias"];

async function sentToday(sb: SupabaseClient, canal: string): Promise<number> {
  const { count } = await sb.from("prospeccao_envios").select("id", { count: "exact", head: true })
    .eq("canal", canal).eq("status", "enviado").gte("enviado_em", startOfTodayBR());
  return count ?? 0;
}

async function nextInQueue(sb: SupabaseClient, canal: string): Promise<(Envio & { empresa: Empresa }) | null> {
  const { data } = await sb.from("prospeccao_envios").select("id, empresa_id, canal, etapa, destino, enviado_em, remote_jid")
    .eq("canal", canal).eq("status", "fila").order("created_at").limit(1).maybeSingle();
  if (!data) return null;
  const { data: empresa } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", data.empresa_id).maybeSingle();
  if (!empresa) {
    await sb.from("prospeccao_envios").update({ status: "cancelado", erro: "Empresa removida" }).eq("id", data.id);
    return null;
  }
  return { ...(data as Envio), empresa: empresa as Empresa };
}

const later = (minutes: number) => new Date(Date.now() + minutes * 60_000 * (1 + Math.random())).toISOString();

/** Texto do envio: a mensagem personalizada da empresa (ou o modelo geral, se a configuração permitir). */
function messageFor(cfg: Config, e: Empresa, canal: "whatsapp" | "email", etapa: number, sistema: string | null): { subject: string; text: string } | null {
  const m = e.mensagens;
  const subject0 = m?.email_assunto || fill(cfg.assunto_email, e, sistema);
  if (etapa === 1 || etapa === 2) {
    const text = etapa === 1 ? m?.followup_48h : m?.followup_5d;
    return text ? { subject: `Re: ${subject0}`, text } : null;
  }
  if (canal === "whatsapp") {
    if (m?.whatsapp) return { subject: "", text: m.whatsapp };
    return cfg.exigir_personalizada ? null : { subject: "", text: fill(cfg.modelo_whatsapp, e, sistema) };
  }
  if (m?.email_corpo) return { subject: subject0, text: m.email_corpo };
  return cfg.exigir_personalizada ? null : { subject: fill(cfg.assunto_email, e, sistema), text: fill(cfg.modelo_email, e, sistema) };
}

/** Um envio de um canal, se tudo permitir: canal ligado, dia/horário, intervalo, limite do dia e conexão. */
async function sendNext(sb: SupabaseClient, cfg: Config, canal: "whatsapp" | "email"): Promise<string> {
  const ativo = canal === "whatsapp" ? cfg.whatsapp_ativo : cfg.email_ativo;
  if (!ativo) return "desligado";
  if (!inWindow(cfg)) return "fora do horário";
  const proximo = canal === "whatsapp" ? cfg.proximo_whatsapp_em : cfg.proximo_email_em;
  if (proximo && new Date(proximo).getTime() > Date.now()) return "aguardando intervalo";
  const limite = canal === "whatsapp" ? cfg.limite_whatsapp_dia : cfg.limite_email_dia;
  if ((await sentToday(sb, canal)) >= limite) return "limite do dia atingido";
  if (canal === "whatsapp" && !(await whatsappConnected())) return "WhatsApp desconectado";
  if (canal === "email" && !gmailConfig()) return "Gmail não configurado";

  // Pula (sem gastar o intervalo) os itens que não podem sair: empresa encerrada, descadastro, sem mensagem, sem WhatsApp.
  for (let attempt = 0; attempt < 5; attempt++) {
    const item = await nextInQueue(sb, canal);
    if (!item) return "fila vazia";
    const e = item.empresa;
    const etapa = item.etapa ?? 0;
    const fail = async (erro: string, status: "erro" | "cancelado" = "erro") => {
      await sb.from("prospeccao_envios").update({ status, erro }).eq("id", item.id);
    };
    if (CLOSED_STATUSES.includes(e.status)) {
      await fail("Empresa fora da prospecção (respondeu, sem interesse, descartada ou pediu para sair)", "cancelado");
      continue;
    }
    if (etapa > 0 && e.status !== "contatada") {
      await fail("Follow-up só para empresa contatada que não respondeu", "cancelado");
      continue;
    }
    const destino = canal === "whatsapp" ? e.whatsapp : normalizeEmail(e.email);
    if (!destino) {
      await fail(canal === "whatsapp" ? "Sem WhatsApp" : "Sem e-mail");
      continue;
    }
    if (await optedOut(sb, canal, destino)) {
      await fail("Pediu para não receber contato", "cancelado");
      continue;
    }
    const msg = messageFor(cfg, e, canal, etapa, await sistemaNome(sb, e.sistema_id));
    if (!msg) {
      await fail(etapa ? "Sem texto de follow-up gerado para a empresa" : "Sem mensagem personalizada (gere as mensagens da empresa)", "cancelado");
      continue;
    }
    try {
      const now = new Date().toISOString();
      if (canal === "whatsapp") {
        const jid = await whatsappJid(destino);
        if (!jid) {
          await fail("Número sem WhatsApp");
          await sb.from("prospeccao_empresas").update({ whatsapp: null }).eq("id", e.id);
          continue;
        }
        const sent = await sendWhatsapp(destino, msg.text);
        await sb.from("prospeccao_envios").update({
          status: "enviado", destino, mensagem: msg.text, message_id: sent.id, remote_jid: sent.jid ?? jid, enviado_em: now, erro: null,
        }).eq("id", item.id);
        await sb.from("prospeccao_config").update({ proximo_whatsapp_em: later(cfg.intervalo_whatsapp_min) }).eq("id", 1);
      } else {
        const messageId = await sendEmail(destino, msg.subject, msg.text, { fromName: cfg.remetente_nome, unsubscribe: await unsubscribeUrl(item.id), empresa: e.nome });
        await sb.from("prospeccao_envios").update({
          status: "enviado", destino, assunto: msg.subject, mensagem: msg.text, message_id: messageId, enviado_em: now, erro: null,
        }).eq("id", item.id);
        await sb.from("prospeccao_config").update({ proximo_email_em: later(cfg.intervalo_email_min) }).eq("id", 1);
      }
      await sb.from("prospeccao_empresas").update({
        ...(e.status === "nova" || e.status === "na_fila" ? { status: "contatada" } : {}),
        primeiro_contato_em: e.primeiro_contato_em ?? now,
        ultimo_contato_em: now,
      }).eq("id", e.id);
      await logInteraction(sb, e.id, "envio", `${ETAPA_LABEL[etapa]} enviado automaticamente por ${canal === "whatsapp" ? "WhatsApp" : "e-mail"}.`, canal);
      return `${ETAPA_LABEL[etapa].toLowerCase()} enviado para ${e.nome}`;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await fail(message.slice(0, 300));
      // Erro do provedor (ex.: Gmail recusou o login): não insiste na rodada.
      return `erro: ${message.slice(0, 200)}`;
    }
  }
  return "itens inválidos pulados";
}

/**
 * Follow-ups automáticos (só com "followup_ativo"): para empresa contatada que não respondeu, no mesmo canal do
 * primeiro contato — o de 48 h depois de 48 h do primeiro contato, o de 5 dias depois de 5 dias (e só se o de 48 h
 * saiu). Entram na fila e saem com os mesmos limites, horários e intervalos.
 */
async function scheduleFollowups(sb: SupabaseClient, cfg: Config): Promise<number> {
  if (!cfg.followup_ativo) return 0;
  const now = Date.now();
  const since = new Date(now - 15 * 86400000).toISOString();
  const { data: sent } = await sb.from("prospeccao_envios").select("empresa_id, canal, etapa, destino")
    .eq("status", "enviado").in("etapa", [0, 1]).gte("enviado_em", since).limit(1000);
  const last = new Map<string, { empresa_id: string; canal: string; etapa: number; destino: string | null }>();
  for (const s of sent ?? []) {
    const key = `${s.empresa_id}|${s.canal}`;
    if ((last.get(key)?.etapa ?? -1) < s.etapa) last.set(key, s);
  }
  const ids = [...new Set([...last.values()].map((s) => s.empresa_id))];
  if (!ids.length) return 0;
  const empresas = new Map<string, Empresa>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).in("id", ids.slice(i, i + 200)).eq("status", "contatada");
    for (const e of (data ?? []) as Empresa[]) empresas.set(e.id, e);
  }
  let created = 0;
  for (const s of last.values()) {
    const e = empresas.get(s.empresa_id);
    if (!e?.primeiro_contato_em || !e.mensagens) continue;
    const age = now - new Date(e.primeiro_contato_em).getTime();
    const next = s.etapa === 0 && age >= 48 * 3600_000 && e.mensagens.followup_48h ? 1
      : s.etapa === 1 && age >= 5 * 86400_000 && e.mensagens.followup_5d ? 2 : 0;
    if (!next) continue;
    const { data: row } = await sb.from("prospeccao_envios")
      .upsert({ empresa_id: e.id, canal: s.canal, etapa: next, destino: s.destino }, { onConflict: "empresa_id,canal,etapa", ignoreDuplicates: true })
      .select("id");
    created += row?.length ?? 0;
  }
  return created;
}

/** Quem respondeu ao WhatsApp de prospecção (até 14 dias depois do envio). */
async function checkReplies(sb: SupabaseClient): Promise<{ verificadas: number; responderam: number; sair: number }> {
  const result = { verificadas: 0, responderam: 0, sair: 0 };
  const cfg = evolutionConfig();
  if (!cfg) return result;
  const since = new Date(Date.now() - REPLY_WINDOW_DAYS * 86400000).toISOString();
  const { data } = await sb.from("prospeccao_envios").select("id, empresa_id, canal, etapa, destino, enviado_em, remote_jid")
    .eq("canal", "whatsapp").eq("status", "enviado").gte("enviado_em", since).not("remote_jid", "is", null)
    .order("verificado_em", { ascending: true, nullsFirst: true }).limit(REPLY_CHECKS_PER_RUN);
  for (const envio of (data ?? []) as Envio[]) {
    const { data: empresa } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", envio.empresa_id).maybeSingle();
    await sb.from("prospeccao_envios").update({ verificado_em: new Date().toISOString() }).eq("id", envio.id);
    if (!empresa || !["contatada", "na_fila"].includes(empresa.status)) continue;
    result.verificadas++;
    try {
      const res = await evo<any>("POST", `/chat/findMessages/${enc(cfg.instance)}`, { where: { key: { remoteJid: envio.remote_jid } }, page: 1, offset: 20 });
      const records: any[] = res?.messages?.records ?? (Array.isArray(res) ? res : []);
      const sentAt = new Date(envio.enviado_em!).getTime() / 1000;
      const inbound = records
        .filter((m) => !m?.key?.fromMe && Number(m?.messageTimestamp ?? 0) >= sentAt - 5)
        .sort((a, b) => Number(a.messageTimestamp) - Number(b.messageTimestamp));
      if (!inbound.length) continue;
      const texts = inbound.map((m) => m?.message?.conversation ?? m?.message?.extendedTextMessage?.text ?? null).filter(Boolean) as string[];
      if (texts.some((t) => OPTOUT_RE.test(t))) {
        await markOptout(sb, empresa as Empresa, "Respondeu SAIR no WhatsApp");
        result.sair++;
      } else {
        await markReplied(sb, empresa as Empresa, "WhatsApp", texts.join("\n") || null);
        result.responderam++;
      }
    } catch (err) {
      console.error("prospeccao: conferência de resposta", err instanceof Error ? err.message : err);
    }
  }
  return result;
}

async function runCycle(sb: SupabaseClient) {
  const cfg = await loadConfig(sb);
  const followups = await scheduleFollowups(sb, cfg);
  const whatsapp = await sendNext(sb, cfg, "whatsapp");
  const email = await sendNext(sb, cfg, "email");
  const respostas = await checkReplies(sb);
  const resultado = { whatsapp, email, respostas, followups_na_fila: followups, em: new Date().toISOString() };
  await sb.from("prospeccao_config").update({ ultima_execucao: resultado.em, ultimo_resultado: resultado }).eq("id", 1);
  return resultado;
}

/* ----------------------------- Inteligência ----------------------------- */

/** Fatos verificados da empresa: dados da fonte e, quando há site próprio, a leitura da página inicial. */
async function collectFacts(sb: SupabaseClient, e: Empresa) {
  const origem = e.origem_dados ?? "fonte não registrada";
  const verificados: string[] = [`Fonte dos dados: ${origem}.`];
  if (e.categoria) verificados.push(`Categoria informada na fonte: ${e.categoria}.`);
  if (e.cidade) verificados.push(`Localização: ${e.cidade}${e.uf ? `/${e.uf}` : ""}${e.endereco ? ` (${e.endereco})` : ""}.`);
  if (e.avaliacao != null) verificados.push(`Avaliação no Google: ${e.avaliacao} com ${e.total_avaliacoes ?? 0} avaliações.`);
  if (e.whatsapp) verificados.push("Telefone de contato é celular (provável WhatsApp).");
  else if (e.telefone) verificados.push("Telefone de contato informado é fixo.");
  if (e.rede_social) {
    const kind = /instagram/i.test(e.rede_social) ? "Instagram" : /facebook|fb\.com/i.test(e.rede_social) ? "Facebook" : /linktr/i.test(e.rede_social) ? "Linktree" : "rede social/link";
    verificados.push(`Link principal da empresa na fonte é ${kind} (${e.rede_social}), não um site próprio.`);
  }
  if (e.website) verificados.push(...(await inspectSite(e.website)));
  else if (e.origem_dados?.startsWith("Google")) verificados.push("O Google Maps não mostra site próprio para a empresa.");
  else if (e.origem_dados === "OpenStreetMap") verificados.push("O OpenStreetMap não tem site cadastrado para a empresa (pode existir sem estar no mapa).");
  else verificados.push("A lista importada não informa site próprio.");
  return {
    nome: e.nome, categoria: e.categoria, cidade: e.cidade, uf: e.uf, endereco: e.endereco, origem: e.origem_dados,
    avaliacao: e.avaliacao, total_avaliacoes: e.total_avaliacoes, tem_whatsapp_celular: !!e.whatsapp, tem_email: !!e.email,
    site: e.website, rede_social: e.rede_social, sistema_foco: await sistemaNome(sb, e.sistema_id), verificados,
  };
}

async function analyzeCompany(sb: SupabaseClient, id: string, userId: string | null) {
  if (!UUID_RE.test(id)) throw new HttpError(400, "Empresa inválida.");
  const { data } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Empresa não encontrada.");
  const e = data as Empresa;
  const cfg = await loadConfig(sb);
  const facts = await collectFacts(sb, e);
  let result;
  try {
    result = await analyze(facts, cfg.remetente_nome || "AMT Sistemas & Soluções");
  } catch (err) {
    throw new HttpError(502, err instanceof Error ? err.message : String(err));
  }
  const analise = { ...result.analysis, fatos_verificados: facts.verificados, modelo: result.model, gerado_em: new Date().toISOString() };
  const { error } = await sb.from("prospeccao_empresas").update({
    analise, mensagens: result.messages, oportunidade: result.analysis.classificacao, analisado_em: analise.gerado_em, mensagens_editadas_em: null,
  }).eq("id", id);
  if (error) throw new Error(error.message);
  await logInteraction(sb, id, "analise", `Análise ${e.mensagens ? "regenerada" : "gerada"}: oportunidade ${result.analysis.classificacao}, confiança ${result.analysis.confianca}. ${result.analysis.oportunidades.map((o) => o.servico).filter(Boolean).join(" + ")}`.trim(), null, userId);
  return { analise, mensagens: result.messages, oportunidade: result.analysis.classificacao };
}

const REGISTER_TYPES = ["contato_manual", "resposta", "interessado", "sem_interesse", "optout", "nota"] as const;

/** Registro manual do painel: contato feito, resposta, interesse, sem interesse, descadastro ou anotação. */
async function register(sb: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  const tipo = String(body.tipo ?? "") as (typeof REGISTER_TYPES)[number];
  if (!UUID_RE.test(id)) throw new HttpError(400, "Empresa inválida.");
  if (!REGISTER_TYPES.includes(tipo)) throw new HttpError(400, "Registro inválido.");
  const { data } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Empresa não encontrada.");
  const e = data as Empresa;
  const canal = channelKey(str(body.canal, 20));
  const nota = str(body.nota, 1000) || null;
  const now = new Date().toISOString();
  switch (tipo) {
    case "contato_manual": {
      await sb.from("prospeccao_empresas").update({
        ...(["nova", "na_fila"].includes(e.status) ? { status: "contatada" } : {}),
        primeiro_contato_em: e.primeiro_contato_em ?? now, ultimo_contato_em: now,
      }).eq("id", id);
      await logInteraction(sb, id, "contato_manual", nota ?? "Contato feito manualmente.", canal, userId);
      return { ok: true };
    }
    case "resposta":
      return { lead_id: await markReplied(sb, e, canal ?? "contato manual", nota, userId) };
    case "interessado": {
      const leadId = await toLead(sb, e, `Marcado como interessado na prospecção em ${new Date().toLocaleString("pt-BR", { timeZone: TZ })}${nota ? `: ${nota}` : "."}`, "qualificado");
      await sb.from("prospeccao_empresas").update({ status: "interessado", lead_id: leadId, respondeu_em: e.status === "respondeu" ? undefined : now }).eq("id", id);
      await cancelQueue(sb, id, "Empresa interessada (segue pelo funil)");
      await logInteraction(sb, id, "interessado", nota, canal, userId);
      return { lead_id: leadId };
    }
    case "sem_interesse": {
      await sb.from("prospeccao_empresas").update({ status: "sem_interesse" }).eq("id", id);
      await cancelQueue(sb, id, "Sem interesse");
      if (e.lead_id) await sb.from("manager_leads").update({ status: "perdido" }).eq("id", e.lead_id).not("status", "in", "(ganho,perdido)");
      await logInteraction(sb, id, "sem_interesse", nota, canal, userId);
      return { ok: true };
    }
    case "optout":
      await markOptout(sb, e, nota ?? "Pedido registrado no painel", userId);
      return { ok: true };
    case "nota":
      if (!nota) throw new HttpError(400, "Escreva a anotação.");
      await logInteraction(sb, id, "nota", nota, canal, userId);
      return { ok: true };
  }
}

/** Mensagens editadas no painel (o que for enviado depois sai com o texto editado). */
async function saveMessages(sb: SupabaseClient, userId: string, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  if (!UUID_RE.test(id)) throw new HttpError(400, "Empresa inválida.");
  const m = (body.mensagens ?? {}) as Record<string, unknown>;
  const mensagens: Messages = {
    email_assunto: str(m.email_assunto, 120),
    email_corpo: str(m.email_corpo, 4000),
    whatsapp: str(m.whatsapp, 1500),
    followup_48h: str(m.followup_48h, 1000),
    followup_5d: str(m.followup_5d, 1000),
  };
  if (!mensagens.whatsapp && !mensagens.email_corpo) throw new HttpError(400, "As mensagens estão vazias.");
  if (mensagens.whatsapp && !/\bSAIR\b/.test(mensagens.whatsapp)) throw new HttpError(400, "Mantenha no WhatsApp a opção de responder SAIR para não receber contato.");
  const { error } = await sb.from("prospeccao_empresas").update({ mensagens, mensagens_editadas_em: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  await logInteraction(sb, id, "mensagens_editadas", "Mensagens editadas no painel.", null, userId);
  return { ok: true };
}

/* --------------------------------- Painel --------------------------------- */

async function panel(sb: SupabaseClient, userId: string, body: Record<string, unknown>): Promise<unknown> {
  const action = String(body.action ?? "");
  switch (action) {
    case "status": {
      const evolution = evolutionConfig();
      const ia = await aiKeyStatus();
      return {
        google: !!Deno.env.get("GOOGLE_PLACES_API_KEY"),
        ia: ia.ok,
        ia_erro: ia.erro,
        categorias_osm: Object.entries(OSM_CATEGORIES).map(([key, c]) => ({ key, label: c.label })),
        gmail: gmailConfig()?.user ?? null,
        whatsapp_configurado: !!evolution,
        whatsapp_conectado: evolution ? await whatsappConnected() : false,
        instancia: evolution?.instance ?? null,
        enviados_hoje: { whatsapp: await sentToday(sb, "whatsapp"), email: await sentToday(sb, "email") },
        dentro_do_horario: inWindow(await loadConfig(sb)),
      };
    }
    case "buscar":
      return await search(sb, userId, body);
    case "importar":
      return await importList(sb, userId, body);
    case "analisar":
      return await analyzeCompany(sb, String(body.id ?? ""), userId);
    case "registrar":
      return await register(sb, userId, body);
    case "salvar_mensagens":
      return await saveMessages(sb, userId, body);
    case "enfileirar":
      return await enqueue(sb, userId, body);
    case "processar":
      return await runCycle(sb);
    case "virar_lead": {
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) throw new HttpError(400, "Empresa inválida.");
      const { data: e } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", id).maybeSingle();
      if (!e) throw new HttpError(404, "Empresa não encontrada.");
      const canal = str(body.canal, 20) || "contato manual";
      return { lead_id: await markReplied(sb, e as Empresa, canal, str(body.nota, 1000) || null, userId) };
    }
    case "optout": {
      const id = String(body.id ?? "");
      if (!UUID_RE.test(id)) throw new HttpError(400, "Empresa inválida.");
      const { data: e } = await sb.from("prospeccao_empresas").select(EMPRESA_COLUMNS).eq("id", id).maybeSingle();
      if (!e) throw new HttpError(404, "Empresa não encontrada.");
      await markOptout(sb, e as Empresa, "Marcado no painel", userId);
      return { ok: true };
    }
    case "testar_whatsapp": {
      const phone = normalizePhone(str(body.numero, 30));
      if (!phone) throw new HttpError(400, "Informe um WhatsApp com DDD.");
      if (!(await whatsappConnected())) throw new HttpError(503, "O WhatsApp do suporte está desconectado.");
      const cfg = await loadConfig(sb);
      const exemplo = { nome: "Empresa Exemplo", cidade: "Campinas", uf: "SP", categoria: "Barbearia" };
      const text = `🧪 Teste da prospecção\n\n${fill(cfg.modelo_whatsapp, exemplo, null)}`;
      await sendWhatsapp(phone, text);
      return { ok: true };
    }
    case "testar_email": {
      const to = normalizeEmail(str(body.email, 200));
      if (!to) throw new HttpError(400, "Informe um e-mail válido.");
      const cfg = await loadConfig(sb);
      const exemplo = { nome: "Empresa Exemplo", cidade: "Campinas", uf: "SP", categoria: "Barbearia" };
      await sendEmail(to, `[Teste] ${fill(cfg.assunto_email, exemplo, null)}`, fill(cfg.modelo_email, exemplo, null), {
        fromName: cfg.remetente_nome, unsubscribe: `${SITE_URL}/descadastro?t=teste`, empresa: exemplo.nome,
      });
      return { ok: true };
    }
    default:
      throw new HttpError(400, "Ação inválida.");
  }
}

/** Link de descadastro dos e-mails (público). */
async function unsubscribe(sb: SupabaseClient, token: string) {
  if (token === "teste") return { ok: true, teste: true };
  const [id, mac] = token.split(".");
  if (!UUID_RE.test(id ?? "") || !mac || !safeEqual(mac, await hmac(id))) throw new HttpError(400, "Link inválido ou expirado.");
  const { data: envio } = await sb.from("prospeccao_envios").select("empresa_id").eq("id", id).maybeSingle();
  if (!envio) throw new HttpError(404, "Link inválido ou expirado.");
  const { data: e } = await sb.from("prospeccao_empresas").select("id, whatsapp, email").eq("id", envio.empresa_id).maybeSingle();
  if (e) await markOptout(sb, e as Empresa, "Link de descadastro do e-mail");
  return { ok: true };
}

/* --------------------------------- Entrada --------------------------------- */

Deno.serve(async (req: Request) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405, headers);
  const sb = db();
  try {
    const internal = req.headers.get("x-admin-push-secret") ?? "";
    if (internal) {
      if (!safeEqual(internal, Deno.env.get("ADMIN_PUSH_SECRET") ?? "")) return json({ error: "Não autorizado." }, 401);
      const internalBody = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      // Uso interno (pg_net, com o segredo do Vault): análise de uma empresa, para testes e reprocessamento.
      if (internalBody.action === "analisar") return json(await analyzeCompany(sb, String(internalBody.id ?? ""), null));
      return json(await runCycle(sb));
    }
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.action === "sair") return json(await unsubscribe(sb, str(body.token, 120)), 200, headers);

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Não autorizado." }, 401, headers);
    const { data: auth } = await sb.auth.getUser(token);
    const userId = auth?.user?.id;
    if (!userId) return json({ error: "Sessão expirada. Entre novamente." }, 401, headers);
    const { data: profile } = await sb.from("admin_users").select("user_id").eq("user_id", userId).eq("active", true).maybeSingle();
    if (!profile) return json({ error: "Acesso restrito aos admins do Control Center." }, 403, headers);
    return json(await panel(sb, userId, body), 200, headers);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : String(err);
    if (status >= 500) console.error("prospeccao:", message);
    return json({ error: status === 500 ? "Erro interno na prospecção." : message }, status, headers);
  }
});
