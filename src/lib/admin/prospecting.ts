import { amtSupabase } from "@/integrations/amt-supabase/client";

// Prospecção ativa (/admin › Prospecção): leitura das tabelas prospeccao_* (RLS: admins do Control Center) e as ações
// da Edge Function prospeccao (busca no OpenStreetMap ou no Google Maps, importação de lista, fila de envios, testes e o
// descadastro público).

const PROSPECTING_URL = "https://yqxmxevphdumyuwlvppg.supabase.co/functions/v1/prospeccao";

export type ProspectStatus = "nova" | "na_fila" | "contatada" | "respondeu" | "interessado" | "sem_interesse" | "descartada" | "optout";
export type Level = "alta" | "media" | "baixa";

export type ProspectAnalysis = {
  segmento: string;
  porte_estimado: string;
  presenca_digital: string;
  fatos_verificados: string[];
  oportunidades_presumidas: string[];
  oportunidades: Array<{ titulo: string; servico: string; problema: string; motivo: string; argumento: string }>;
  classificacao: Level;
  confianca: Level;
  justificativa: string;
  modelo?: string;
  gerado_em?: string;
};

export type ProspectMessages = {
  email_assunto: string;
  email_corpo: string;
  whatsapp: string;
  followup_48h: string;
  followup_5d: string;
};

export type Interaction = {
  id: string;
  empresa_id: string;
  tipo: "analise" | "mensagens_editadas" | "envio" | "contato_manual" | "resposta" | "interessado" | "sem_interesse" | "optout" | "nota";
  canal: string | null;
  descricao: string | null;
  created_at: string;
};
export type Channel = "whatsapp" | "email";

export type Prospect = {
  id: string;
  busca_id: string | null;
  sistema_id: string | null;
  nome: string;
  categoria: string | null;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  rede_social: string | null;
  tem_site: boolean;
  google_maps_url: string | null;
  avaliacao: number | null;
  total_avaliacoes: number | null;
  status: ProspectStatus;
  lead_id: string | null;
  respondeu_em: string | null;
  observacoes: string | null;
  created_at: string;
  oportunidade: Level | null;
  analise: ProspectAnalysis | null;
  mensagens: ProspectMessages | null;
  analisado_em: string | null;
  mensagens_editadas_em: string | null;
  origem_dados: string | null;
  primeiro_contato_em: string | null;
  ultimo_contato_em: string | null;
  /** Nota do lead (0 a 100) e os sinais dela (supabase/functions/prospeccao/pontuacao.ts). */
  nicho: string | null;
  nota: number | null;
  faixa: "quente" | "morno" | "frio" | null;
  motivos: string[] | null;
  situacao_site: "sem_site" | "rede_social" | "quebrado" | "fraco" | "ok" | "a_verificar" | null;
  ultima_avaliacao_em: string | null;
  dor: string | null;
  franquia: boolean;
};

export type ProspectSearch = {
  id: string;
  termo: string;
  cidades: string[];
  status: "processando" | "concluida" | "erro";
  encontradas: number;
  novas: number;
  com_site: number;
  duplicadas: number;
  sem_telefone: number;
  erro: string | null;
  created_at: string;
};

export type Dispatch = {
  id: string;
  empresa_id: string;
  canal: Channel;
  etapa: number;
  status: "fila" | "enviado" | "erro" | "cancelado";
  destino: string | null;
  assunto: string | null;
  mensagem: string | null;
  erro: string | null;
  created_at: string;
  enviado_em: string | null;
};

export type ProspectConfig = {
  whatsapp_ativo: boolean;
  email_ativo: boolean;
  limite_whatsapp_dia: number;
  limite_email_dia: number;
  intervalo_whatsapp_min: number;
  intervalo_email_min: number;
  hora_inicio: number;
  hora_fim: number;
  dias_semana: number[];
  remetente_nome: string;
  modelo_whatsapp: string;
  assunto_email: string;
  modelo_email: string;
  proximo_whatsapp_em: string | null;
  proximo_email_em: string | null;
  ultima_execucao: string | null;
  ultimo_resultado: { whatsapp?: string; email?: string; respostas?: { verificadas: number; responderam: number; sair: number } } | null;
  followup_ativo: boolean;
  exigir_personalizada: boolean;
  finalidade: string;
  /** Rodada automática: busca, mensagens e fila sozinhas (supabase/functions/prospeccao, autoRound). */
  rodada_ativa: boolean;
  rodada_categorias: string[];
  rodada_reserva_dias: number;
  rodada_resultado: {
    enfileiradas?: number; reserva?: number; precisa?: number; em?: string;
    busca?: { alvo?: string; novas?: number; encontradas?: number; erro?: string; status?: string } | null;
  } | null;
  /** Início do aquecimento (limites de 30% a 100% em 3 semanas). */
  aquecimento_inicio: string | null;
  /** Quem escreve as mensagens: a IA local do PC (H:/ia) ou a OpenAI. */
  ia_motor: "local" | "openai";
  ia_local_visto_em: string | null;
};

export type ProspectingStatus = {
  google: boolean;
  ia: boolean;
  /** Por que a IA não está funcionando (chave vencida, inválida, sem crédito…). */
  ia_erro?: string | null;
  categorias_osm: Array<{ key: string; label: string }>;
  gmail: string | null;
  whatsapp_configurado: boolean;
  whatsapp_conectado: boolean;
  instancia: string | null;
  enviados_hoje: { whatsapp: number; email: number };
  dentro_do_horario: boolean;
  /** Limite de hoje com o aquecimento. */
  limite_hoje: { whatsapp: number; email: number };
  rodada: { alvos: number; buscados: number; ia_pendentes: number; na_fila: number };
  faixas?: { quente: number; morno: number; frio: number };
  google_mes?: { buscas: number; detalhes: number; limite_buscas: number; limite_detalhes: number };
  ia_local_visto_em: string | null;
};

export type SearchSource = "osm" | "google";
export type SearchResult = { busca_id: string; encontradas: number; novas: number; com_site: number; duplicadas: number; sem_telefone: number; erro: string | null };
export type ImportRow = { nome: string; telefone?: string; whatsapp?: string; email?: string; cidade?: string; uf?: string; categoria?: string; instagram?: string; site?: string; endereco?: string };

export const PROSPECT_STATUS: Array<{ key: ProspectStatus; label: string; className: string }> = [
  { key: "nova", label: "Nova", className: "bg-blue-50 text-blue-700" },
  { key: "na_fila", label: "Na fila", className: "bg-amber-50 text-amber-800" },
  { key: "contatada", label: "Contatada", className: "bg-indigo-50 text-indigo-700" },
  { key: "respondeu", label: "Respondeu", className: "bg-emerald-50 text-emerald-700" },
  { key: "interessado", label: "Interessado", className: "bg-emerald-100 text-emerald-800" },
  { key: "sem_interesse", label: "Sem interesse", className: "bg-slate-100 text-slate-600" },
  { key: "descartada", label: "Descartada", className: "bg-slate-100 text-slate-500" },
  { key: "optout", label: "Não quer contato", className: "bg-red-50 text-red-700" },
];

export const OPPORTUNITY: Record<Level, { label: string; className: string }> = {
  alta: { label: "Oportunidade alta", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  media: { label: "Oportunidade média", className: "bg-amber-50 text-amber-800 border-amber-200" },
  baixa: { label: "Oportunidade baixa", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

export const STAGE_LABEL = ["Primeiro contato", "Follow-up 48 h", "Follow-up 5 dias"];

/** Situações em que a empresa saiu da prospecção ativa. */
export const CLOSED_PROSPECT: ProspectStatus[] = ["descartada", "optout", "sem_interesse"];

export const TEMPLATE_VARIABLES = ["{empresa}", "{cidade}", "{uf}", "{categoria}", "{sistema}"];

/** Sugestões de busca: negócios que costumam não ter site nem sistema. */
export const SEARCH_SUGGESTIONS = [
  "academia de jiu-jitsu", "academia de muay thai", "escola de artes marciais", "barbearia", "salão de beleza",
  "pet shop", "clínica veterinária", "restaurante", "pizzaria", "oficina mecânica", "pousada", "estúdio de pilates",
];

export const CAPITALS = [
  "Rio Branco/AC", "Maceió/AL", "Macapá/AP", "Manaus/AM", "Salvador/BA", "Fortaleza/CE", "Brasília/DF", "Vitória/ES",
  "Goiânia/GO", "São Luís/MA", "Cuiabá/MT", "Campo Grande/MS", "Belo Horizonte/MG", "Belém/PA", "João Pessoa/PB",
  "Curitiba/PR", "Recife/PE", "Teresina/PI", "Rio de Janeiro/RJ", "Natal/RN", "Porto Alegre/RS", "Porto Velho/RO",
  "Boa Vista/RR", "Florianópolis/SC", "São Paulo/SP", "Aracaju/SE", "Palmas/TO",
];

export const WEEKDAYS = [
  [0, "Dom"], [1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"],
] as const;

async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await amtSupabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  let response: Response;
  try {
    response = await fetch(PROSPECTING_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error("A prospecção não respondeu. Verifique a conexão e tente de novo.");
  }
  const result = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? "Não foi possível concluir a operação.");
  return result;
}

export const prospecting = {
  status: () => call<ProspectingStatus>("status"),
  search: (input: { fonte: SearchSource; termo: string; categoria: string | null; cidades: string[]; somente_sem_site: boolean; sistema_id: string | null }) =>
    call<SearchResult>("buscar", input),
  importList: (linhas: ImportRow[], origem: string, sistema_id: string | null) =>
    call<SearchResult & { ignoradas: number }>("importar", { linhas, origem, sistema_id }),
  enqueue: (ids: string[], canais: Channel[]) =>
    call<{ na_fila: number; sem_contato: number; ja_enviado: number; bloqueadas: number; sem_mensagem: number }>("enfileirar", { ids, canais }),
  analyze: (id: string) => call<{ analise: ProspectAnalysis; mensagens: ProspectMessages; oportunidade: Level }>("analisar", { id }),
  saveMessages: (id: string, mensagens: ProspectMessages) => call<{ ok: true }>("salvar_mensagens", { id, mensagens }),
  register: (id: string, tipo: "contato_manual" | "resposta" | "interessado" | "sem_interesse" | "optout" | "nota", canal: string | null, nota: string) =>
    call<{ ok?: true; lead_id?: string | null }>("registrar", { id, tipo, canal, nota }),
  runNow: () => call<{ whatsapp: string; email: string; respostas: { verificadas: number; responderam: number; sair: number } }>("processar"),
  toLead: (id: string, canal: string, nota: string) => call<{ lead_id: string | null }>("virar_lead", { id, canal, nota }),
  optout: (id: string) => call<{ ok: true }>("optout", { id }),
  testWhatsapp: (numero: string) => call<{ ok: true }>("testar_whatsapp", { numero }),
  testEmail: (email: string) => call<{ ok: true }>("testar_email", { email }),
};

export async function loadProspecting() {
  const [empresas, buscas, envios, config] = await Promise.all([
    amtSupabase.from("prospeccao_empresas").select("*").order("created_at", { ascending: false }).limit(2000),
    amtSupabase.from("prospeccao_buscas").select("*").order("created_at", { ascending: false }).limit(20),
    amtSupabase.from("prospeccao_envios").select("id,empresa_id,canal,etapa,status,destino,assunto,mensagem,erro,created_at,enviado_em").order("created_at", { ascending: false }).limit(1000),
    amtSupabase.from("prospeccao_config").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (empresas.error || config.error) throw new Error("Não foi possível carregar a prospecção.");
  return {
    prospects: (empresas.data ?? []) as Prospect[],
    searches: (buscas.data ?? []) as ProspectSearch[],
    dispatches: (envios.data ?? []) as Dispatch[],
    config: (config.data ?? null) as ProspectConfig | null,
  };
}

export async function loadInteractions(empresaId: string): Promise<Interaction[]> {
  const { data, error } = await amtSupabase.from("prospeccao_interacoes").select("*").eq("empresa_id", empresaId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Não foi possível carregar o histórico.");
  return (data ?? []) as Interaction[];
}

export async function updateProspect(id: string, patch: Partial<Pick<Prospect, "email" | "status" | "observacoes" | "whatsapp">>) {
  const { error } = await amtSupabase.from("prospeccao_empresas").update(patch).in("id", [id]);
  if (error) throw new Error("Não foi possível salvar a empresa.");
}

export async function discardProspects(ids: string[]) {
  const { error } = await amtSupabase.from("prospeccao_empresas").update({ status: "descartada" }).in("id", ids);
  if (error) throw new Error("Não foi possível descartar.");
  await amtSupabase.from("prospeccao_envios").update({ status: "cancelado" }).in("empresa_id", ids).eq("status", "fila");
}

export async function cancelDispatch(id: string) {
  const { error } = await amtSupabase.from("prospeccao_envios").update({ status: "cancelado" }).eq("id", id).eq("status", "fila");
  if (error) throw new Error("Não foi possível cancelar o envio.");
}

export async function saveProspectConfig(patch: Partial<ProspectConfig>) {
  const { error } = await amtSupabase.from("prospeccao_config").update(patch).eq("id", 1);
  if (error) throw new Error("Não foi possível salvar a configuração. Confira os limites (WhatsApp até 200/dia, e-mail até 400/dia).");
}

/** Descadastro público (link dos e-mails). */
export async function unsubscribeProspect(token: string) {
  const response = await fetch(PROSPECTING_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "sair", token }),
  });
  const result = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(result.error ?? "Não foi possível concluir o descadastro.");
}

/** Mesmas variáveis da função (para a prévia dos modelos). */
export function fillTemplate(template: string, p: { nome: string; cidade: string | null; uf: string | null; categoria: string | null }, sistema: string | null) {
  const vars: Record<string, string> = {
    empresa: p.nome,
    cidade: p.cidade ?? "sua cidade",
    uf: p.uf ?? "",
    categoria: (p.categoria ?? "").toLowerCase() || "negócio",
    sistema: sistema ?? "AMT Sistemas",
  };
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m)).trim();
}

export function prettyPhone(d: string | null) {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d ?? "");
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : d ? `+${d}` : "—";
}

/* ------------------------------ Importar lista ------------------------------ */

// Cabeçalhos aceitos (sem acento, minúsculos) → campo da importação.
const IMPORT_HEADERS: Array<[keyof ImportRow, RegExp]> = [
  ["nome", /^(nome|empresa|razao social|nome fantasia|estabelecimento|negocio|title|name)/],
  ["whatsapp", /^(whatsapp|whats|zap|celular|cel)/],
  ["telefone", /^(telefone|fone|tel|phone|contato)/],
  ["email", /^(e-?mail|mail)/],
  ["cidade", /^(cidade|municipio|city)/],
  ["uf", /^(uf|estado|state)$/],
  ["categoria", /^(categoria|segmento|ramo|tipo|category)/],
  ["instagram", /^(instagram|insta|ig)/],
  ["site", /^(site|website|url)/],
  ["endereco", /^(endereco|address|logradouro)/],
];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

function splitLine(line: string, sep: string): string[] {
  if (sep === "\t") return line.split("\t");
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Lê o texto colado de uma planilha (Google Planilhas/Excel copiam com tabulação) ou um CSV (vírgula ou ponto e
 * vírgula). A 1ª linha precisa ter os títulos das colunas: nome, telefone/whatsapp, e-mail, cidade, uf, categoria...
 */
export function parseImport(text: string): { rows: ImportRow[]; columns: string[]; error: string | null } {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], columns: [], error: "Cole a planilha com a linha de títulos e ao menos uma empresa." };
  const first = lines[0];
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = splitLine(first, sep).map(plain);
  const map = headers.map((h) => IMPORT_HEADERS.find(([, re]) => re.test(h))?.[0] ?? null);
  if (!map.includes("nome")) return { rows: [], columns: [], error: "Não achei a coluna do nome. A 1ª linha precisa ter os títulos (ex.: nome, telefone, cidade, uf)." };
  if (!map.some((k) => k === "telefone" || k === "whatsapp" || k === "email")) return { rows: [], columns: [], error: "Inclua uma coluna de telefone, WhatsApp ou e-mail." };
  const rows: ImportRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, sep);
    const row: ImportRow = { nome: "" };
    map.forEach((key, i) => {
      const v = (cells[i] ?? "").trim();
      if (key && v && !row[key]) row[key] = v;
    });
    if (row.nome) rows.push(row);
  }
  return { rows, columns: map.filter(Boolean) as string[], error: rows.length ? null : "Nenhuma linha com nome." };
}

export const FAIXA_LABEL: Record<"quente" | "morno" | "frio", { label: string; className: string }> = {
  quente: { label: "Quente", className: "border-red-200 bg-red-50 text-red-700" },
  morno: { label: "Morno", className: "border-amber-200 bg-amber-50 text-amber-800" },
  frio: { label: "Frio", className: "border-sky-200 bg-sky-50 text-sky-700" },
};

export const SITE_LABEL: Record<string, string> = {
  sem_site: "sem site", rede_social: "só rede social", quebrado: "site fora do ar", fraco: "site fraco", ok: "site ok", a_verificar: "site a conferir",
};

/** Maior nota primeiro; sem nota no fim; empate, a mais recente. */
export function byScore(a: Pick<Prospect, "nota" | "created_at">, b: Pick<Prospect, "nota" | "created_at">) {
  return (b.nota ?? -1) - (a.nota ?? -1) || b.created_at.localeCompare(a.created_at);
}

/** Lista priorizada em CSV (separador ;, para abrir direto no Excel em português). */
export function prospectsCsv(list: Prospect[]): string {
  const head = ["nota", "faixa", "nome", "nicho", "cidade/bairro", "telefone", "tipo_telefone", "situacao_site", "n_avaliacoes", "nota_google",
    "ultima_avaliacao", "idade_cnpj", "porte", "dor_principal", "motivos", "google_maps_url", "status_prospeccao", "data_ultimo_contato", "origem_dado"];
  const cell = (v: unknown) => {
    const t = v === null || v === undefined ? "" : String(v);
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const day = (v: string | null) => (v ? v.slice(0, 10) : "");
  const rows = [...list].sort(byScore).map((p) => [
    p.nota, p.faixa, p.nome, p.nicho ?? p.categoria, [p.cidade && `${p.cidade}${p.uf ? `/${p.uf}` : ""}`, p.endereco].filter(Boolean).join(" · "),
    prettyPhone(p.whatsapp ?? p.telefone), p.whatsapp ? "celular" : p.telefone ? "fixo" : "", p.situacao_site ? SITE_LABEL[p.situacao_site] : "",
    p.total_avaliacoes, p.avaliacao, day(p.ultima_avaliacao_em), "", "", p.dor, (p.motivos ?? []).join(" · "), p.google_maps_url, p.status,
    day(p.ultimo_contato_em), p.origem_dados,
  ].map(cell).join(";"));
  return "\ufeff" + [head.join(";"), ...rows].join("\r\n");
}
