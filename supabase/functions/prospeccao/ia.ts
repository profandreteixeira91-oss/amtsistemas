// Inteligência comercial da prospecção: fatos verificados sobre a empresa (dados da fonte e leitura do site) e a
// análise + mensagens. Quem escreve é a IA local do PC do dono (llama.cpp em H:/ia, ferramentas/ia-local no repositório,
// que busca o prompt por `ia_pendentes` e devolve o texto por `ia_salvar`) ou a OpenAI (segredo OPENAI_API_KEY; modelo
// em OPENAI_MODEL, opcional), conforme prospeccao_config.ia_motor. Os dois usam o mesmo prompt (buildPrompt) e a mesma
// leitura da resposta (parseResult).
//
// Foco (decisão do dono em 21/12/2026): só desenvolvimento — sites, sistemas sob medida, automações e IA. Produto pronto
// da AMT (Dojo Manager e outros) não entra na prospecção.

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
B. Sistemas sob medida: gestão empresarial, CRM, agendamento, pedidos, estoque, financeiro e cobrança, aplicações web, painéis e dashboards.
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
- Academias e estúdios: site com planos e horários, agendamento de aulas e atendimento automatizado no WhatsApp.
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
0. FOCO: a AMT oferece aqui só desenvolvimento sob medida (sites, sistemas, automações e IA). A empresa não tem site próprio verificado: a 1ª oportunidade é sempre o site (ou página com WhatsApp, catálogo ou agendamento, conforme o segmento); a 2ª, se houver, é uma automação ou sistema simples. Nunca ofereça produto pronto ou de outro nome (ex.: Dojo Manager), nem "teste grátis".
1. Use apenas os FATOS VERIFICADOS recebidos. Não invente dados (funcionários, faturamento, ferramentas usadas, número de clientes, problemas). Não afirme que a empresa não usa algo sem evidência nos fatos: quando for suposição, trate como hipótese ("muitas empresas do setor...", "talvez", "caso vocês...").
2. Separe fatos de hipóteses: "oportunidades_presumidas" são hipóteses suas, escritas como hipótese.
3. Escolha no máximo DUAS oportunidades prioritárias, cada uma ligada a um serviço do portfólio. Prefira a que tem evidência nos fatos (ex.: sem site próprio verificado → site; site sem WhatsApp/chat → automação de atendimento).
4. Classificação: "alta" = deficiência digital verificável e solução diretamente do portfólio; "media" = presença digital razoável, mas com possível ganho em automação, integração ou modernização; "baixa" = sem necessidade identificável ou informação insuficiente. "confianca" reflete quanto os fatos sustentam a análise.
5. Venda uma melhoria para o negócio (mais clientes, menos trabalho manual, atendimento mais rápido, organização), não "programação". Benefícios antes de características técnicas. Não garanta resultados nem use números inventados.
6. Mensagens individualizadas: cite o nome da empresa, a cidade e algo concreto dos fatos. Nada de texto genérico quando houver dado específico.
7. Português do Brasil, tom humano e cordial, sem exageros, sem emojis em excesso (no máximo 1 no WhatsApp), sem CAIXA ALTA, sem prometer preço.
8. E-MAIL: assunto curto e específico (até 70 caracteres, sem "spam words" como "grátis!!!", "promoção"); corpo com saudação, apresentação breve da AMT Sistemas & Soluções, referência à empresa, a oportunidade identificada, a solução indicada, o benefício esperado e um convite para uma conversa rápida (ex.: 15 minutos). 120 a 180 palavras. Assine com "{assinatura}" e o site amtsistemas.com.br. Não inclua link de descadastro (ele é adicionado automaticamente).
9. WHATSAPP: curto e conversacional (50 a 90 palavras), saudação, quem está falando ("{assinatura}"), AMT em uma frase, referência à empresa, uma oportunidade, uma possível solução e UMA pergunta simples no fim. Use *negrito* do WhatsApp no máximo uma vez. Não escreva a linha de descadastro (SAIR): ela é adicionada automaticamente.
10. FOLLOW-UPS (servem para WhatsApp e e-mail): diferentes da primeira mensagem, curtos (25 a 60 palavras), educados, sem pressão, retomando a oportunidade apresentada. followup_48h: retoma e oferece algo útil (ex.: exemplo ou ideia rápida). followup_5d: último contato, deixa a porta aberta. Não escreva a linha de descadastro (SAIR): ela é adicionada automaticamente.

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

/**
 * Versão curta para a IA local (llama.cpp no processador do PC do dono, ~1,5 token/s): as mesmas regras, sem os campos
 * de análise que a mensagem não usa e com textos mais curtos. Medido em 21/12/2026: o prompt completo levava ~15 min por
 * empresa no i5-3330.
 */
const LOCAL_SYSTEM_PROMPT = `Você escreve a prospecção da AMT Sistemas & Soluções (amtsistemas.com.br), que desenvolve sob medida sites, sistemas, automação de WhatsApp e inteligência artificial para pequenas empresas.

A empresa recebida não tem site próprio funcionando (os fatos dizem se não tem site, se tem só rede social ou se o site está fora do ar ou antigo). Ofereça o site descrito em oferta_sugerida (é o que serve para o segmento: não troque por cardápio, catálogo ou agendamento de outro ramo) e, só se fizer sentido, UMA automação simples. Se os fatos citarem uma reclamação dos clientes, mostre como resolver, sem citar a avaliação.

REGRAS:
- Use só os fatos recebidos. O que não estiver neles é hipótese ("talvez", "caso vocês..."). Você não sabe nada sobre movimento, engajamento, seguidores, clientes ou produtos da empresa: não comente.
- O nome da empresa é um nome, não um produto. Cite o nome da empresa e a cidade no e-mail e no WhatsApp. Fale do benefício para o negócio (mais clientes, menos trabalho manual, atendimento mais rápido).
- Sem preço, sem prometer resultado, sem "teste grátis", sem produto pronto ou de outro nome.
- Português do Brasil, tom humano e cordial, no máximo 1 emoji no WhatsApp, sem CAIXA ALTA.
- Não escreva linha de descadastro nem a palavra SAIR: ela entra automaticamente.
- Assine como "{assinatura}".

Responda SOMENTE com este JSON:
{"segmento": "string", "classificacao": "alta | media | baixa", "confianca": "alta | media | baixa", "justificativa": "1 frase",
"oportunidades": [{"titulo": "string", "servico": "string", "motivo": "o fato que sustenta"}],
"email_assunto": "até 60 caracteres, sem palavras de spam",
"email_corpo": "90 a 130 palavras com quebras de linha \\n: saudação, quem somos em 1 frase, a empresa, a oportunidade, o benefício, convite para uma conversa de 15 minutos, assinatura e amtsistemas.com.br",
"whatsapp": "40 a 70 palavras: 'Olá, equipe da <nome da empresa>!', quem fala, que encontrou a empresa em <cidade> sem site próprio, a oportunidade e UMA pergunta simples no fim",
"followup_48h": "20 a 40 palavras: retoma com uma ideia útil, sem pressão",
"followup_5d": "20 a 35 palavras: último contato, deixa a porta aberta"}`;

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

/**
 * Linha fixa do fim de toda mensagem de WhatsApp da prospecção (1ª e follow-ups). O suporte do Dojo
 * (amtdojomanager, supabase/functions/support-inbox/amt-sistemas.ts) reconhece esta frase para pôr a conversa na caixa
 * "AMT Sistemas" e não responder com o menu do Dojo: ao mudá-la, mude lá e faça o deploy das duas funções.
 */
export const PROSPECT_OPTOUT_LINE = "Se não quiser receber contato da AMT Sistemas, é só responder SAIR.";

/** Troca qualquer linha de SAIR escrita pela IA pela linha fixa. */
export function withOptoutLine(text: string): string {
  const body = text.split("\n").filter((l) => !/\bSAIR\b/i.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return body ? `${body}\n\n${PROSPECT_OPTOUT_LINE}` : "";
}

/** Prompt da análise (sistema + empresa). "local": a versão curta para a IA do PC (mesmas regras, menos texto). */
const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const COMIDA_RE = /restaurante|lanchonete|cafe|pizzaria|padaria|confeitaria|doceria|hamburg|acai|sorvet|bar\b|food|alimentacao|padarias|comida|marmit|pastel|churrasc|bistro/;

/** O site certo para o ramo, pela categoria e pelo nome (o modelo local trocava: ofereceu "cardápio" a uma ótica). */
export function ofertaDoSegmento(categoria: string | null, nome = ""): string {
  const t = fold(`${categoria ?? ""} ${nome}`);
  if (/otica|optic|oculos/.test(t)) return "site com vitrine de armações e lentes e agendamento do exame de vista pelo WhatsApp";
  if (/grafica|copiadora|copyshop|impress|printer|printing/.test(t)) return "site com os serviços da gráfica e pedido de orçamento online, com envio do arquivo";
  if (/comunicacao visual|letreiro|placa|fachada|sign|adesiv|plotagem/.test(t)) return "site com portfólio dos trabalhos e pedido de orçamento online";
  if (COMIDA_RE.test(t)) return "site com cardápio digital e pedidos pelo WhatsApp";
  if (/salao|barbearia|beleza|estetica|cabelei|manicure|hairdresser|beauty|spa\b|sobrancelha/.test(t)) return "site com agendamento online e lembrete automático no WhatsApp";
  if (/clinica|dentist|odonto|saude|fisio|psicolog|medic|laborat|nutri|veterin/.test(t)) return "site com os atendimentos e agendamento de consultas com confirmação automática no WhatsApp";
  if (/pet|banho e tosa|racao/.test(t)) return "site com agendamento de banho e tosa e lembretes no WhatsApp";
  if (/hotel|pousada|hostel|hospedagem|guest/.test(t)) return "site com fotos, acomodações e reservas pelo WhatsApp";
  if (/oficina|mecanic|auto|pneu|funilaria|lava.?jato|car_repair|automotivo/.test(t)) return "site com os serviços e pedido de orçamento online";
  if (/academia|fitness|crossfit|pilates|danca|luta|gym/.test(t)) return "site com planos, horários e aula experimental pelo WhatsApp";
  if (/loja|boutique|moda|roupa|calcad|presente|shop|lojas|store/.test(t)) return "site com catálogo dos produtos e pedidos pelo WhatsApp";
  return "site com os serviços da empresa e contato direto pelo WhatsApp";
}

/**
 * Texto pronto do segmento (decisão do dono, 21/12/2026): quando a IA local erra duas vezes na mesma empresa, a
 * mensagem sai deste modelo, com o nome, a cidade e a oferta certa do ramo (`ofertaDoSegmento`). Não afirma nada além
 * do que a busca verificou (empresa sem site próprio).
 */
export function mensagensProntas(
  e: { nome: string; cidade: string | null; uf: string | null; categoria: string | null },
  assinatura: string,
): { analysis: Analysis; messages: Messages } {
  const oferta = ofertaDoSegmento(e.categoria, e.nome);
  const onde = e.cidade ? ` em ${e.cidade}${e.uf ? `/${e.uf}` : ""}` : "";
  const assunto = `Um site próprio para a ${e.nome}`;
  const messages: Messages = {
    email_assunto: assunto.length <= 60 ? assunto : "Um site próprio para a sua empresa",
    email_corpo: [
      `Olá, equipe da ${e.nome},`,
      "Sou da AMT Sistemas & Soluções, que desenvolve sites, sistemas e automações sob medida para pequenas empresas.",
      `Encontrei a ${e.nome}${onde} e vi que vocês ainda não têm um site próprio. Hoje boa parte das pessoas pesquisa no Google antes de ligar ou visitar, e um site ajuda a ser encontrado e passa mais confiança.`,
      `Para vocês, pensamos em um ${oferta}, feito sob medida e fácil de atualizar.`,
      "Podemos conversar 15 minutos esta semana para eu mostrar como ficaria?",
      `${assinatura}\namtsistemas.com.br`,
    ].join("\n\n"),
    whatsapp: withOptoutLine(
      `Olá, equipe da ${e.nome}! Aqui é da AMT Sistemas & Soluções, que desenvolve sites e sistemas sob medida para pequenas empresas. ` +
        `Encontrei a ${e.nome}${onde} e não achei um site próprio de vocês. Podemos montar um ${oferta}, do jeito do negócio de vocês. ` +
        "Posso mandar uma ideia de como ficaria?",
    ),
    followup_48h: withOptoutLine(`Olá, equipe da ${e.nome}! Passando para saber se viram minha mensagem. Se quiserem, mando um exemplo de ${oferta} para vocês verem como ficaria.`),
    followup_5d: withOptoutLine(`Olá, equipe da ${e.nome}! Último contato por aqui, para não incomodar. Se um dia pensarem em ter um site ou automatizar o atendimento, é só chamar. ${assinatura}`),
  };
  const analysis: Analysis = {
    segmento: e.categoria ?? "Pequena empresa",
    porte_estimado: "não informado",
    presenca_digital: "Sem site próprio encontrado",
    oportunidades_presumidas: [],
    oportunidades: [{ titulo: "Site próprio", servico: oferta, problema: "Sem site próprio", motivo: "A busca não encontrou site próprio", argumento: "" }],
    classificacao: "media",
    confianca: "media",
    justificativa: "Texto pronto do segmento: a IA local errou duas vezes nesta empresa.",
  };
  return { analysis, messages };
}

export function buildPrompt(facts: Facts, assinatura: string, modo: "completo" | "local" = "completo"): { system: string; user: string } {
  const system = (modo === "local" ? LOCAL_SYSTEM_PROMPT : SYSTEM_PROMPT).replaceAll("{assinatura}", assinatura);
  const user = `Analise esta empresa e gere as mensagens.\n\nDADOS DA EMPRESA (fonte: ${facts.origem ?? "não informada"}):\n${JSON.stringify({
    nome: facts.nome,
    categoria: facts.categoria,
    cidade: facts.cidade && `${facts.cidade}${facts.uf ? `/${facts.uf}` : ""}`,
    endereco: facts.endereco,
    avaliacao_google: facts.avaliacao != null ? `${facts.avaliacao} (${facts.total_avaliacoes ?? 0} avaliações)` : null,
    // Contato não entra no prompt local: o modelo pequeno repetia "sem WhatsApp celular" na mensagem.
    ...(modo === "local"
      ? { oferta_sugerida: ofertaDoSegmento(facts.categoria, facts.nome) }
      : { tem_whatsapp_celular: facts.tem_whatsapp_celular, tem_email: facts.tem_email }),
  }, null, 2)}\n\nFATOS VERIFICADOS:\n${facts.verificados.map((f) => `- ${f}`).join("\n")}`;
  return { system, user };
}

/** Lê o JSON devolvido pela IA (OpenAI ou local). Erro em português quando vem fora do formato ou sem as mensagens. */
export function parseResult(text: string): { analysis: Analysis; messages: Messages } {
  let data: Record<string, unknown>;
  try {
    // Modelos locais às vezes cercam o JSON com ```json ... ```.
    const raw = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    data = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {
    throw new Error("A IA devolveu uma resposta fora do formato.");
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
    whatsapp: withOptoutLine(clean(data.whatsapp, 1500)),
    followup_48h: withOptoutLine(clean(data.followup_48h, 1000)),
    followup_5d: withOptoutLine(clean(data.followup_5d, 1000)),
  };
  if (!messages.email_corpo || !messages.whatsapp) throw new Error("A IA não gerou as mensagens.");
  return { analysis, messages };
}

/**
 * Conferência das mensagens da IA local (modelo pequeno inventa): o WhatsApp e o e-mail citam a empresa e nenhum dos
 * dois fala do que a IA não tem como saber. Devolve o motivo da recusa ou null; recusada, a empresa volta para a IA.
 */
export function checkLocalMessages(m: Messages, nome: string, categoria: string | null = null): string | null {
  const palavras = fold(nome).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !["the", "dos", "das", "ltda", "comercio"].includes(w));
  const cita = (t: string) => !palavras.length || palavras.some((w) => fold(t).includes(w));
  if (!cita(m.whatsapp)) return "o WhatsApp não cita o nome da empresa";
  if (!cita(m.email_corpo)) return "o e-mail não cita o nome da empresa";
  const inventado = /engajamento|seguidores|muito movimento|bastante movimento|sucesso nas redes|muitos clientes/;
  if ([m.whatsapp, m.email_corpo, m.followup_48h, m.followup_5d].some((t) => inventado.test(fold(t)))) return "a mensagem comenta o que a IA não tem como saber (engajamento, seguidores, movimento)";
  const interno = /fui encontrad|falei com voc|conversei com voc|armadura|sem whatsapp|whatsapp celular|nao tem whatsapp|nao tem e-?mail|sem e-?mail/;
  if ([m.whatsapp, m.email_corpo, m.followup_48h, m.followup_5d].some((t) => interno.test(fold(t)))) return "a mensagem repete dado interno (contato da empresa) ou fala como se a AMT tivesse sido encontrada";
  const comida = COMIDA_RE.test(fold(`${categoria ?? ""} ${nome}`));
  if (!comida && [m.whatsapp, m.email_corpo, m.followup_48h, m.followup_5d].some((t) => /cardapio|delivery/.test(fold(t)))) return "a mensagem fala em cardápio para empresa que não é de alimentação";
  return null;
}

export async function analyze(facts: Facts, assinatura: string): Promise<{ analysis: Analysis; messages: Messages; model: string }> {
  if (!aiConfigured()) throw new Error("IA não configurada (segredo OPENAI_API_KEY).");
  const { system, user } = buildPrompt(facts, assinatura);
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
    try {
      return { ...parseResult(r.text), model };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(`OpenAI: ${lastError}`.slice(0, 300));
}
