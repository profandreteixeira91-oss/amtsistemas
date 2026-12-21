// Nota do lead (0 a 100) da prospecção de sites e sistemas (orientações do dono em 21/12/2026). "Lead quente" =
// encaixa no perfil + tem a necessidade + está ativo e consegue pagar + dá para contatar agora.
//
// Função pura (scoreLead): a rodada automática usa a nota para escolher quem recebe mensagem primeiro. Os pesos
// padrão ficam em PESOS; prospeccao_config.pontuacao_pesos (jsonb) sobrescreve qualquer um sem deploy. Faixas:
// quente >= 70, morno 40 a 69, frio < 40. Os motivos saem em linguagem simples, para o painel e para a IA.

export const PESOS = {
  // Necessidade
  sem_site: 30,
  so_rede_social: 20,
  site_quebrado: 20,
  site_fraco: 10,
  dor_nas_avaliacoes: 15,
  // Atividade / capacidade de pagar
  avaliacoes_50: 15,
  avaliacoes_15: 8,
  avaliacao_recente: 10,
  nota_4: 5,
  horario: 3,
  porte_me_epp: 5,
  // Timing
  cnpj_6_a_24_meses: 10,
  // Contato
  telefone: 5,
  celular: 5,
  // Penalidades
  franquia: -25,
  cnpj_baixa_confianca: -5,
};
export type Pesos = typeof PESOS;

export const FAIXAS = { quente: 70, morno: 40 } as const;
export type Faixa = "quente" | "morno" | "frio";

/** Situação do site (verificação só da página inicial, site.ts). */
export type SituacaoSite = "sem_site" | "rede_social" | "quebrado" | "fraco" | "ok" | "a_verificar";

export type LeadSinais = {
  situacao_site: SituacaoSite;
  operacional?: boolean | null;
  nao_contatar?: boolean;
  contatado_90_dias?: boolean;
  total_avaliacoes?: number | null;
  avaliacao?: number | null;
  ultima_avaliacao_em?: string | null;
  tem_horario?: boolean | null;
  /** Porte da Receita: "MEI", "ME", "EPP" ou "DEMAIS". */
  porte?: string | null;
  cnpj_aberto_em?: string | null;
  cnpj_confianca?: "alta" | "baixa" | null;
  telefone?: boolean;
  celular?: boolean;
  franquia?: boolean;
  /** Rótulo da dor mais citada nas avaliações (nunca o texto). */
  dor?: string | null;
};

export type Nota = { nota: number; faixa: Faixa; motivos: string[]; descartar: string | null };

const MOTIVO_SITE: Record<SituacaoSite, string | null> = {
  sem_site: "Sem site",
  rede_social: "Só tem Instagram/Linktree/WhatsApp, sem site",
  quebrado: "Site fora do ar",
  fraco: "Site sem HTTPS ou não abre bem no celular",
  ok: null,
  a_verificar: null,
};

export function faixaDa(nota: number): Faixa {
  return nota >= FAIXAS.quente ? "quente" : nota >= FAIXAS.morno ? "morno" : "frio";
}

const meses = (de: string, ate: Date) => (ate.getTime() - new Date(de).getTime()) / (30.44 * 86400000);

export function scoreLead(l: LeadSinais, pesos: Partial<Pesos> = {}, hoje = new Date()): Nota {
  const p = { ...PESOS, ...pesos };
  const motivos: string[] = [];
  let nota = 0;
  const soma = (pontos: number, motivo: string | null) => {
    nota += pontos;
    if (motivo) motivos.push(motivo);
  };

  if (l.operacional === false) return { nota: 0, faixa: "frio", motivos: ["Fechada no Google"], descartar: "Empresa fechada (Google)" };
  if (l.nao_contatar) return { nota: 0, faixa: "frio", motivos: ["Pediu para não ser contatada"], descartar: "Lista de não contatar" };
  if (l.contatado_90_dias) return { nota: 0, faixa: "frio", motivos: ["Contatada nos últimos 90 dias"], descartar: "Contatada nos últimos 90 dias" };

  // Necessidade
  const site = { sem_site: p.sem_site, rede_social: p.so_rede_social, quebrado: p.site_quebrado, fraco: p.site_fraco, ok: 0, a_verificar: 0 }[l.situacao_site];
  soma(site, MOTIVO_SITE[l.situacao_site]);
  if (l.dor) soma(p.dor_nas_avaliacoes, `Clientes reclamam de ${l.dor}`);

  // Atividade
  const n = l.total_avaliacoes ?? 0;
  if (n >= 50) soma(p.avaliacoes_50, `${n} avaliações`);
  else if (n >= 15) soma(p.avaliacoes_15, `${n} avaliações`);
  if (l.ultima_avaliacao_em && meses(l.ultima_avaliacao_em, hoje) <= 3) soma(p.avaliacao_recente, "Avaliação recente");
  if ((l.avaliacao ?? 0) >= 4) soma(p.nota_4, `Nota ${String(l.avaliacao).replace(".", ",")} no Google`);
  if (l.tem_horario) soma(p.horario, null);
  if (l.porte && ["ME", "EPP"].includes(l.porte.toUpperCase())) soma(p.porte_me_epp, `Porte ${l.porte.toUpperCase()}`);

  // Timing
  if (l.cnpj_aberto_em) {
    const m = meses(l.cnpj_aberto_em, hoje);
    if (m >= 6 && m <= 24) soma(p.cnpj_6_a_24_meses, `Aberta há ${Math.round(m)} meses`);
  }

  // Contato
  if (l.telefone || l.celular) soma(p.telefone, null);
  if (l.celular) soma(p.celular, "Celular (provável WhatsApp)");

  // Penalidades
  if (l.franquia) soma(p.franquia, "Parece franquia ou rede (mesmo nome em outras cidades)");
  if (l.cnpj_confianca === "baixa") soma(p.cnpj_baixa_confianca, null);

  nota = Math.max(0, Math.min(100, Math.round(nota)));
  // Site que funciona não é lead desta prospecção (o foco é quem não tem site).
  const descartar = l.situacao_site === "ok" ? "Já tem site funcionando" : null;
  return { nota, faixa: faixaDa(nota), motivos, descartar };
}

/* -------------------------------- Avaliações -------------------------------- */

const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Dores citadas nas avaliações → rótulo. Só o rótulo é guardado, nunca o texto nem o nome de quem avaliou. */
const DORES: Array<[string, RegExp]> = [
  ["demora no orçamento", /orcamento|orcamentos/],
  ["demora no atendimento", /demora|demorou|demorad|muito tempo|esperei|espera/],
  ["não responderem", /nao responde|nao respondem|nao retorna|sem resposta|nao atende|ninguem atende|visualiza e nao/],
  ["atraso na entrega", /atras|prazo|nao entregou|entrega/],
  ["erro no pedido", /errad|erro|veio diferente|trocaram/],
  ["atendimento", /atendimento (ruim|pessimo|horrivel)|mal atendid|grosseir|descaso/],
];

/** A dor mais citada nas avaliações ruins (nota <= 3), ou null. */
export function dorDasAvaliacoes(avaliacoes: Array<{ texto: string | null; nota: number | null }>): string | null {
  const conta = new Map<string, number>();
  for (const a of avaliacoes) {
    if (!a.texto || (a.nota ?? 5) > 3) continue;
    const t = fold(a.texto);
    for (const [rotulo, re] of DORES) if (re.test(t)) conta.set(rotulo, (conta.get(rotulo) ?? 0) + 1);
  }
  let melhor: string | null = null;
  for (const [rotulo, n] of conta) if (!melhor || n > (conta.get(melhor) ?? 0)) melhor = rotulo;
  return melhor;
}
