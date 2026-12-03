// Inteligência comercial da prospecção: fatos verificados sobre a empresa (dados da fonte e leitura do site) e a
// análise + mensagens geradas pela OpenAI (segredo OPENAI_API_KEY, o mesmo do agente de desenvolvimento do Control
// Center; modelo em OPENAI_MODEL, opcional).

export type Facts = {
  nome: string;
  categoria: string | null;
  cidade: string | null;
  uf: string | null;
  endereco: string | null;
  origem: string | null;
  avaliacao: number | null;
  total_avaliacoes: number | null;
  tem_whatsapp_celular: boolean;
  tem_email: boolean;
  site: string | null;
  rede_social: string | null;
  sistema_foco: string | null;
  /** Fatos objetivos, em frases curtas, com a fonte. */
  verificados: string[];
};

export type Analysis = {
  segmento: string;
  porte_estimado: string;
  presenca_digital: string;
  oportunidades_presumidas: string[];
  oportunidades: Array<{ titulo: string; servico: string; problema: string; motivo: string; argumento: string }>;
  classificacao: "alta" | "media" | "baixa";
  confianca: "alta" | "media" | "baixa";
  justificativa: string;
};

export type Messages = {
  email_assunto: string;
  email_corpo: string;
  whatsapp: string;
  followup_48h: string;
  followup_5d: string;
};

/* ------------------------------ Leitura do site ------------------------------ */

const CHAT_WIDGETS: Array<[RegExp, string]> = [
  [/tawk\.to/i, "Tawk.to"], [/jivosite|jivochat/i, "JivoChat"], [/zendesk|zopim/i, "Zendesk"], [/intercom/i, "Intercom"],
  [/crisp\.chat/i, "Crisp"], [/manychat/i, "ManyChat"], [/blip\.ai|take\.net/i, "Blip"], [/hubspot/i, "HubSpot"],
  [/rdstation|rd-station/i, "RD Station"], [/octadesk/i, "Octadesk"], [/kommo|amocrm/i, "Kommo"], [/chatwoot/i, "Chatwoot"],
];
const PLATFORMS: Array<[RegExp, string]> = [
  [/wix\.com|wixstatic/i, "Wix"], [/wp-content|wordpress/i, "WordPress"], [/shopify/i, "Shopify"], [/nuvemshop|tiendanube/i, "Nuvemshop"],
  [/lojaintegrada/i, "Loja Integrada"], [/vtex/i, "VTEX"], [/squarespace/i, "Squarespace"], [/webnode/i, "Webnode"], [/sites\.google/i, "Google Sites"],
];

/** Lê a página inicial do site (até 600 KB, 8 s) e devolve fatos objetivos. Nunca inventa: só o que está no HTML. */
export async function inspectSite(url: string): Promise<string[]> {
  const facts: string[] = [];
  let html = "";
  let finalUrl = url;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; AMT-Sistemas-Prospeccao/1.0; +https://amtsistemas.com.br)", accept: "text/html" },
      signal: AbortSignal.timeout(8000),
    });
    finalUrl = res.url || url;
    if (!res.ok) {
      facts.push(`O site informado (${url}) respondeu com erro HTTP ${res.status} na verificação.`);
      await res.body?.cancel();
      return facts;
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (reader && size < 600_000) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
    }
    await reader?.cancel().catch(() => undefined);
    const all = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      all.set(c, offset);
      offset += c.length;
    }
    html = new TextDecoder().decode(all);
  } catch (err) {
    facts.push(`Não foi possível abrir o site informado (${url}) na verificação (${(err as Error)?.name === "TimeoutError" ? "sem resposta em 8 s" : "erro de conexão"}).`);
    return facts;
  }

  facts.push(`Site próprio verificado: ${finalUrl}${finalUrl.startsWith("https://") ? "" : " (sem HTTPS)"}.`);
  const title = /<title[^>]*>([^<]{1,160})<\/title>/i.exec(html)?.[1]?.trim();
  if (title) facts.push(`Título da página inicial: "${title.replace(/\s+/g, " ")}".`);
  const desc = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,240})/i.exec(html)?.[1];
  if (desc) facts.push(`Descrição do site: "${desc.trim()}".`);
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) facts.push("A página inicial não tem a marcação de versão para celular (meta viewport).");
  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
  const year = years.length ? Math.max(...years) : null;
  const thisYear = new Date().getFullYear();
  if (year && year <= thisYear - 2) facts.push(`O rodapé do site mostra © ${year} (possível sinal de site desatualizado).`);
  if (/wa\.me\/|api\.whatsapp\.com|whatsapp:\/\//i.test(html)) facts.push("O site tem link ou botão para WhatsApp.");
  else facts.push("Não foi encontrado link de WhatsApp na página inicial do site.");
  const chats = CHAT_WIDGETS.filter(([re]) => re.test(html)).map(([, n]) => n);
  if (chats.length) facts.push(`O site usa ferramenta de atendimento/CRM: ${chats.join(", ")}.`);
  else facts.push("Não foi encontrado chat ou ferramenta de atendimento automatizado na página inicial do site.");
  if (/agend|marcar (uma )?consulta|reserv|booking|check-?in/i.test(html)) facts.push("O site menciona agendamento ou reservas.");
  if (/carrinho|add[-_ ]to[-_ ]cart|checkout|comprar agora/i.test(html)) facts.push("O site tem recursos de loja virtual (carrinho/compra).");
  if (/<form/i.test(html)) facts.push("O site tem formulário de contato ou captação.");
  const platform = PLATFORMS.find(([re]) => re.test(html))?.[1];
  if (platform) facts.push(`Plataforma do site: ${platform}.`);
  if (/instagram\.com\//i.test(html)) facts.push("O site tem link para Instagram.");
  return facts;
}

/* --------------------------------- Prompt --------------------------------- */

const PORTFOLIO = `
A. Sites e presença digital: sites institucionais e comerciais, landing pages, páginas de vendas, catálogos digitais, portais, lojas virtuais.
B. Sistemas: gestão empresarial/ERP sob medida, CRM, sistemas para clínicas, restaurantes, hotéis/pousadas, veterinárias, academias (AMT Dojo Manager), financeiro e cobrança, SaaS e white label, aplicações web, painéis e dashboards.
C. Automação de WhatsApp: atendimento automatizado, chatbots comerciais, qualificação e distribuição de leads, respostas automáticas, agendamento automatizado, integração do WhatsApp com sistemas, notificações e acompanhamento de clientes, recuperação de oportunidades.
D. Automação comercial e de prospecção: identificação e enriquecimento de leads, mensagens personalizadas, follow-ups, funil de vendas, integração CRM + WhatsApp + e-mail, campanhas.
E. Automação empresarial: tarefas repetitivas, integração entre plataformas e APIs, processos administrativos e financeiros, cobranças, relatórios automáticos, fluxos de aprovação.
F. Inteligência artificial: assistentes e agentes de IA para atendimento e vendas, IA no WhatsApp, qualificação de leads, conteúdo comercial, automação de processos.
G. Consultoria: digitalização de processos, oportunidades de automação, modernização de sistemas, soluções sob demanda, integração de ferramentas.`.trim();

const SEGMENTS = `
- Clínicas e consultórios: site, agendamento, CRM e automação de WhatsApp.
- Restaurantes, lanchonetes e cafés: site, cardápio digital, pedidos e automação de atendimento.
- Hotéis e pousadas: site com acomodações, reservas e atendimento automatizado.
- Comércio e lojas: catálogo digital, loja virtual e CRM.
- Imobiliárias: site, captação de leads e automação comercial.
- Academias, estúdios e artes marciais: sistema de gestão (alunos, mensalidades, presença), CRM e atendimento automatizado.
- Salões, barbearias e estética: agendamento online, lembretes automáticos no WhatsApp, site.
- Pet shops e veterinárias: sistema veterinário, agendamento e lembretes por WhatsApp.
- Prestadores de serviços: site, prospecção, CRM e automação de atendimento.
- Escritórios (contabilidade, advocacia): site, gestão de clientes e automação administrativa.
- Distribuidoras: gestão, vendas e automação comercial.
- Indústrias: sistemas personalizados e automação operacional.
- Empresas de tecnologia: desenvolvimento sob demanda e integrações.
(Sugestões iniciais, não regras: considere os dados de cada empresa.)`.trim();

const SYSTEM_PROMPT = `Você é um profissional experiente de inteligência comercial B2B da AMT Sistemas & Soluções (amtsistemas.com.br), empresa brasileira que desenvolve soluções digitais sob medida para empresas modernizarem suas operações, venderem mais, automatizarem tarefas e melhorarem resultados.

PORTFÓLIO (nunca apresente tudo; escolha só o que faz sentido para a empresa):
${PORTFOLIO}

OPORTUNIDADES POR SEGMENTO:
${SEGMENTS}

REGRAS OBRIGATÓRIAS:
1. Use apenas os FATOS VERIFICADOS recebidos. Não invente dados (funcionários, faturamento, ferramentas usadas, número de clientes, problemas). Não afirme que a empresa não usa algo sem evidência nos fatos: quando for suposição, trate como hipótese ("muitas empresas do setor...", "talvez", "caso vocês...").
2. Separe fatos de hipóteses: "oportunidades_presumidas" são hipóteses suas, escritas como hipótese.
3. Escolha no máximo DUAS oportunidades prioritárias, cada uma ligada a um serviço do portfólio. Prefira a que tem evidência nos fatos (ex.: sem site próprio verificado → site; site sem WhatsApp/chat → automação de atendimento).
4. Classificação: "alta" = deficiência digital verificável e solução diretamente do portfólio; "media" = presença digital razoável, mas com possível ganho em automação, integração ou modernização; "baixa" = sem necessidade identificável ou informação insuficiente. "confianca" reflete quanto os fatos sustentam a análise.
5. Venda uma melhoria para o negócio (mais clientes, menos trabalho manual, atendimento mais rápido, organização), não "programação". Benefícios antes de características técnicas. Não garanta resultados nem use números inventados.
6. Mensagens individualizadas: cite o nome da empresa, a cidade e algo concreto dos fatos. Nada de texto genérico quando houver dado específico.
7. Português do Brasil, tom humano e cordial, sem exageros, sem emojis em excesso (no máximo 1 no WhatsApp), sem CAIXA ALTA, sem prometer preço.
8. E-MAIL: assunto curto e específico (até 70 caracteres, sem "spam words" como "grátis!!!", "promoção"); corpo com saudação, apresentação breve da AMT Sistemas & Soluções, referência à empresa, a oportunidade identificada, a solução indicada, o benefício esperado e um convite para uma conversa rápida (ex.: 15 minutos). 120 a 180 palavras. Assine com "{assinatura}" e o site amtsistemas.com.br. Não inclua link de descadastro (ele é adicionado automaticamente).
9. WHATSAPP: curto e conversacional (50 a 90 palavras), saudação, quem está falando ("{assinatura}"), AMT em uma frase, referência à empresa, uma oportunidade, uma possível solução e UMA pergunta simples no fim. Use *negrito* do WhatsApp no máximo uma vez. Termine com a linha: "Se não quiser receber nosso contato, é só responder SAIR."
10. FOLLOW-UPS (servem para WhatsApp e e-mail): diferentes da primeira mensagem, curtos (25 a 60 palavras), educados, sem pressão, retomando a oportunidade apresentada. followup_48h: retoma e oferece algo útil (ex.: exemplo ou ideia rápida). followup_5d: último contato, deixa a porta aberta. Ambos terminam com "Se preferir não receber mais mensagens, responda SAIR."

Responda SOMENTE com um JSON válido neste formato:
{
  "segmento": "string",
  "porte_estimado": "micro | pequeno | médio | indefinido — com uma frase do porquê",
  "presenca_digital": "resumo de 1 a 2 frases baseado só nos fatos",
  "oportunidades_presumidas": ["hipóteses, escritas como hipóteses"],
  "oportunidades": [{"titulo": "string", "servico": "serviço do portfólio", "problema": "problema ou oportunidade", "motivo": "por que recomendar, citando o fato", "argumento": "argumento comercial sugerido"}],
  "classificacao": "alta | media | baixa",
  "confianca": "alta | media | baixa",
  "justificativa": "1 a 2 frases",
  "email_assunto": "string",
  "email_corpo": "string com quebras de linha \\n",
  "whatsapp": "string com quebras de linha \\n",
  "followup_48h": "string",
  "followup_5d": "string"
}`;

/* --------------------------------- OpenAI --------------------------------- */

const FALLBACK_MODELS = ["gpt-4.1-mini", "gpt-4o-mini", "gpt-5-mini"];

export const aiConfigured = () => !!(Deno.env.get("OPENAI_API_KEY") ?? "").trim();

/** Erro da OpenAI em português, com o que fazer (chave vencida/inválida, sem crédito). */
function friendlyOpenAiError(status: number, message: string): string {
  if (/expired/i.test(message)) {
    return "A chave da OpenAI (OPENAI_API_KEY) venceu. Crie outra em platform.openai.com/api-keys e troque o segredo no Supabase (Edge Functions › Secrets).";
  }
  if (status === 401 || /invalid_api_key|incorrect api key/i.test(message)) {
    return "A chave da OpenAI (OPENAI_API_KEY) é inválida. Confira o segredo no Supabase (Edge Functions › Secrets).";
  }
  if (status === 429 && /quota|billing|insufficient/i.test(message)) {
    return "A conta da OpenAI está sem crédito. Adicione saldo em platform.openai.com (Billing).";
  }
  return `OpenAI: ${message}`;
}

let keyCheck: { at: number; ok: boolean; erro: string | null } | null = null;

/**
 * A chave da OpenAI funciona de fato? Consulta gratuita (lista de modelos), guardada por 10 minutos.
 * Antes o painel só via se o segredo existia e mostrava "IA" verde com a chave vencida.
 */
export async function aiKeyStatus(): Promise<{ ok: boolean; erro: string | null }> {
  if (!aiConfigured()) return { ok: false, erro: "Falta o segredo OPENAI_API_KEY no Supabase (Edge Functions › Secrets)." };
  if (keyCheck && Date.now() - keyCheck.at < 10 * 60_000) return { ok: keyCheck.ok, erro: keyCheck.erro };
  try {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { authorization: `Bearer ${(Deno.env.get("OPENAI_API_KEY") ?? "").trim()}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      await res.body?.cancel();
      keyCheck = { at: Date.now(), ok: true, erro: null };
    } else {
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string } };
      keyCheck = { at: Date.now(), ok: false, erro: friendlyOpenAiError(res.status, `${body.error?.code ?? ""} ${body.error?.message ?? `HTTP ${res.status}`}`) };
    }
  } catch {
    // Falha de rede momentânea: não guarda, tenta de novo na próxima consulta.
    return { ok: false, erro: "Não foi possível falar com a OpenAI agora. Tente de novo em instantes." };
  }
  return { ok: keyCheck.ok, erro: keyCheck.erro };
}

async function chat(model: string, system: string, user: string): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${(Deno.env.get("OPENAI_API_KEY") ?? "").trim()}`, "content-type": "application/json" },
    body: JSON.stringify({ model, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await res.json().catch(() => ({}))) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string; code?: string } };
  if (!res.ok) return { ok: false, status: res.status, message: `${body.error?.code ?? ""} ${body.error?.message ?? `HTTP ${res.status}`}`.trim() };
  return { ok: true, text: body.choices?.[0]?.message?.content ?? "" };
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const level = (v: unknown): "alta" | "media" | "baixa" => {
  const s = String(v ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return s.startsWith("alt") ? "alta" : s.startsWith("med") ? "media" : "baixa";
};

const WA_OPTOUT = "Se não quiser receber nosso contato, é só responder SAIR.";
const FU_OPTOUT = "Se preferir não receber mais mensagens, responda SAIR.";
const ensureOptout = (text: string, line: string) => (/\bSAIR\b/.test(text) ? text : `${text}\n\n${line}`);

export async function analyze(facts: Facts, assinatura: string): Promise<{ analysis: Analysis; messages: Messages; model: string }> {
  if (!aiConfigured()) throw new Error("IA não configurada (segredo OPENAI_API_KEY).");
  const system = SYSTEM_PROMPT.replaceAll("{assinatura}", assinatura);
  const user = `Analise esta empresa e gere as mensagens.\n\nDADOS DA EMPRESA (fonte: ${facts.origem ?? "não informada"}):\n${JSON.stringify({
    nome: facts.nome,
    categoria: facts.categoria,
    cidade: facts.cidade && `${facts.cidade}${facts.uf ? `/${facts.uf}` : ""}`,
    endereco: facts.endereco,
    avaliacao_google: facts.avaliacao != null ? `${facts.avaliacao} (${facts.total_avaliacoes ?? 0} avaliações)` : null,
    tem_whatsapp_celular: facts.tem_whatsapp_celular,
    tem_email: facts.tem_email,
    sistema_da_amt_em_foco: facts.sistema_foco,
  }, null, 2)}\n\nFATOS VERIFICADOS:\n${facts.verificados.map((f) => `- ${f}`).join("\n")}`;

  const preferred = (Deno.env.get("OPENAI_MODEL") ?? "").trim();
  const models = [...new Set([preferred, ...FALLBACK_MODELS].filter(Boolean))];
  let lastError = "IA indisponível.";
  for (const model of models) {
    const r = await chat(model, system, user);
    if (!r.ok) {
      lastError = r.message;
      // Modelo inexistente/sem acesso: tenta o próximo. Outros erros (chave, cota) param aqui.
      if (r.status === 404 || /model/i.test(r.message)) continue;
      keyCheck = null;
      throw new Error(friendlyOpenAiError(r.status, r.message).slice(0, 300));
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(r.text);
    } catch {
      lastError = "A IA devolveu uma resposta fora do formato.";
      continue;
    }
    const oportunidades = (Array.isArray(data.oportunidades) ? data.oportunidades : []).slice(0, 2).map((o: any) => ({
      titulo: clean(o?.titulo, 120), servico: clean(o?.servico, 160), problema: clean(o?.problema, 400),
      motivo: clean(o?.motivo, 400), argumento: clean(o?.argumento, 500),
    })).filter((o) => o.titulo || o.servico);
    const analysis: Analysis = {
      segmento: clean(data.segmento, 120),
      porte_estimado: clean(data.porte_estimado, 200),
      presenca_digital: clean(data.presenca_digital, 500),
      oportunidades_presumidas: (Array.isArray(data.oportunidades_presumidas) ? data.oportunidades_presumidas : []).map((s) => clean(s, 300)).filter(Boolean).slice(0, 6),
      oportunidades,
      classificacao: level(data.classificacao),
      confianca: level(data.confianca),
      justificativa: clean(data.justificativa, 500),
    };
    const messages: Messages = {
      email_assunto: clean(data.email_assunto, 120),
      email_corpo: clean(data.email_corpo, 4000),
      whatsapp: ensureOptout(clean(data.whatsapp, 1500), WA_OPTOUT),
      followup_48h: ensureOptout(clean(data.followup_48h, 1000), FU_OPTOUT),
      followup_5d: ensureOptout(clean(data.followup_5d, 1000), FU_OPTOUT),
    };
    if (!messages.email_corpo || !messages.whatsapp) {
      lastError = "A IA não gerou as mensagens.";
      continue;
    }
    return { analysis, messages, model };
  }
  throw new Error(`OpenAI: ${lastError}`.slice(0, 300));
}
