// AMT Assist — mensalidade (funções puras). Preço por tabela: a assinatura guarda a tabela em que entrou
// (`atd_assinaturas.tabela_preco`), e preço novo vale só para assinatura nova. Todo valor cobrado sai de `precoDoPlano`.
// Cobrança pelo Mercado Pago (decisão do dono, 26/12/2026): uma fatura por período (`atd_pagamentos`), paga no checkout
// (PIX, cartão ou boleto). Cada fatura paga libera de seu vencimento até o mesmo dia do mês seguinte (ou do ano
// seguinte, no anual), fim do dia em Brasília. A AMT nunca soma período à mão sem um pagamento.
import { DIAS_TOLERANCIA } from "./assinatura.ts";

export type PlanoAtd = "essencial" | "profissional";
export type CicloAtd = "mensal" | "anual";

/** "teste": preço simbólico para a AMT testar o pagamento de ponta a ponta; só vale para a empresa marcada à mão no
 * banco (`atd_assinaturas.tabela_preco = 'teste'`). Nunca é a tabela atual nem aparece na página pública. */
export type TabelaPreco = "2026-12" | "teste";
export const TABELA_ATUAL: TabelaPreco = "2026-12";
export const TABELA_TESTE: TabelaPreco = "teste";

type ItemTabela = { mensalCentavos: number };

/** Anual = 10 mensalidades por 12 meses (2 meses grátis). */
export const MESES_PAGOS_NO_ANUAL = 10;

const TABELAS: Record<TabelaPreco, Record<PlanoAtd, ItemTabela>> = {
  "2026-12": {
    essencial: { mensalCentavos: 9700 },
    profissional: { mensalCentavos: 14700 },
  },
  teste: {
    essencial: { mensalCentavos: 200 },
    profissional: { mensalCentavos: 300 },
  },
};

/**
 * Tabela em que a empresa assina: quem já assinou mantém a sua; empresa marcada para teste fica na de teste; quem
 * assina pela primeira vez (ou de novo, depois de cancelar) entra na tabela atual.
 */
export function tabelaParaAssinar(a: { assinada_em: string | null; tabela_preco: string }): string {
  if (a.assinada_em || a.tabela_preco === TABELA_TESTE) return a.tabela_preco;
  return TABELA_ATUAL;
}

export type InfoPlano = {
  id: PlanoAtd;
  nome: string;
  resumo: string;
  recursos: string[];
  /** Plano que ainda não pode ser contratado (o recurso que o diferencia não existe). */
  disponivel: boolean;
};

export const PLANOS_ATD: readonly InfoPlano[] = [
  {
    id: "essencial",
    nome: "Essencial",
    resumo: "Robô no WhatsApp da empresa, com fluxo do seu jeito.",
    recursos: [
      "1 número de WhatsApp (QR Code)",
      "Fluxos sem limite, com modelos por tipo de negócio",
      "Texto, foto, vídeo, áudio, PDF, localização e PIX",
      "Horário de atendimento",
      "Caixa de conversas para a equipe assumir",
      "Suporte da AMT em português",
    ],
    disponivel: true,
  },
  {
    id: "profissional",
    nome: "Profissional",
    resumo: "Tudo do Essencial, mais o Direct do Instagram.",
    recursos: [
      "Tudo do Essencial",
      "Direct do Instagram no mesmo fluxo",
      "Ajuda para montar o fluxo",
    ],
    disponivel: false,
  },
];

export function precoDoPlano(tabela: string, plano: PlanoAtd, ciclo: CicloAtd): number {
  const t = TABELAS[tabela as TabelaPreco] ?? TABELAS[TABELA_ATUAL];
  const mensal = t[plano].mensalCentavos;
  return ciclo === "anual" ? mensal * MESES_PAGOS_NO_ANUAL : mensal;
}

export function nomeDoPlano(plano: string, ciclo: string): string {
  const p = PLANOS_ATD.find((x) => x.id === plano)?.nome ?? plano;
  return `${p} (${ciclo === "anual" ? "anual" : "mensal"})`;
}

// ---------- datas (Brasília, sem horário de verão desde 2019) ----------

const FUSO = "America/Sao_Paulo";

/** Data de hoje (AAAA-MM-DD) em Brasília. */
export function hojeBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Soma meses a uma data AAAA-MM-DD; dia 31 vira o último dia do mês quando ele não existe. */
export function somarMeses(ymd: string, meses: number): string {
  const [a, m, d] = ymd.split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const dia = Math.min(d, diasNoMes(ano, mes));
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Até quando um pagamento com esse vencimento libera o robô (fim do dia, Brasília), em ISO. */
export function periodoAte(vencimento: string, ciclo: CicloAtd): string {
  return new Date(
    `${somarMeses(vencimento, ciclo === "anual" ? 12 : 1)}T23:59:59-03:00`,
  ).toISOString();
}

/**
 * Vencimento da próxima fatura: no fim do teste (quem assina durante o teste não perde dias) ou do período pago, mesmo
 * que já tenha passado, se ainda está na tolerância (pagar atrasado não ganha dias). Passou da tolerância: hoje.
 */
export function proximoVencimento(
  a: { status: string; teste_fim: string | null; periodo_fim: string | null },
  agora: Date,
): string {
  const hoje = hojeBrasilia(agora);
  const base = a.status === "teste" ? a.teste_fim : (a.periodo_fim ?? a.teste_fim);
  const ms = base ? Date.parse(base) : NaN;
  if (!Number.isFinite(ms)) return hoje;
  if (ms + DIAS_TOLERANCIA * 86400_000 <= agora.getTime()) return hoje;
  return hojeBrasilia(new Date(ms));
}

/** Dias antes do vencimento em que a tela chama para pagar (antes disso, o pagamento adiantado fica discreto). */
export const DIAS_AVISO_FATURA = 7;

// ---------- faturas e pagamentos do Mercado Pago ----------

export type StatusPagamento = "pendente" | "pago" | "estornado" | "cancelado";

/** `external_reference` da fatura no Mercado Pago (a conta é a mesma de outros sistemas da AMT). */
export const referenciaFatura = (faturaId: string) => `atd:${faturaId}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id da fatura a partir do `external_reference`; null se não é do AMT Assist. */
export function faturaDaReferencia(ref: unknown): string | null {
  if (typeof ref !== "string" || !ref.startsWith("atd:")) return null;
  const id = ref.slice(4);
  return UUID.test(id) ? id.toLowerCase() : null;
}

export type PagamentoMp = {
  id: number | string;
  status: string;
  payment_type_id?: string | null;
  date_approved?: string | null;
  transaction_amount?: number | null;
  currency_id?: string | null;
  external_reference?: string | null;
};

export type FaturaAtd = {
  status: StatusPagamento;
  valor_centavos: number;
  mp_pagamento_id: string | null;
};

export type MudancaFatura = {
  status: StatusPagamento;
  mp_pagamento_id: string;
  forma: string | null;
  pago_em: string | null;
};

/**
 * O que um pagamento do Mercado Pago (já buscado na API, nunca o do webhook) muda na fatura. Aprovado no valor certo
 * paga a fatura, mesmo cancelada (dinheiro recebido vale: libera o período). Estorno ou contestação só desfaz a fatura
 * paga por esse mesmo pagamento. Recusado, pendente ou expirado é só uma tentativa: a fatura continua como está.
 */
export function faturaAposPagamentoMp(f: FaturaAtd, mp: PagamentoMp): MudancaFatura | null {
  const id = String(mp.id);
  const status = String(mp.status ?? "").toLowerCase();
  if (status === "approved") {
    if (f.status === "pago" || f.status === "estornado") return null;
    if ((mp.currency_id ?? "BRL") !== "BRL") return null;
    if (Math.round(Number(mp.transaction_amount ?? 0) * 100) < f.valor_centavos) return null;
    return {
      status: "pago",
      mp_pagamento_id: id,
      forma: mp.payment_type_id ?? null,
      pago_em: mp.date_approved ?? null,
    };
  }
  if (status === "refunded" || status === "charged_back") {
    if (f.status !== "pago" || f.mp_pagamento_id !== id) return null;
    return {
      status: "estornado",
      mp_pagamento_id: id,
      forma: mp.payment_type_id ?? null,
      pago_em: null,
    };
  }
  return null;
}

/** Nome da forma de pagamento (Mercado Pago ou AMT Pagamentos) para a tela. */
export function nomeDaForma(forma: string | null): string | null {
  if (!forma) return null;
  const nomes: Record<string, string> = {
    pix: "PIX",
    pix_automatico: "Pix Automático",
    cartao: "Cartão de crédito",
    boleto: "Boleto",
    bank_transfer: "PIX",
    credit_card: "Cartão de crédito",
    debit_card: "Cartão de débito",
    prepaid_card: "Cartão pré-pago",
    ticket: "Boleto",
    account_money: "Saldo Mercado Pago",
  };
  return nomes[forma] ?? forma;
}

export type PagamentoResumo = { status: StatusPagamento; periodoAte: string | null };

/**
 * Situação da assinatura depois dos pagamentos: pago até o maior período pago. Sem estorno, nunca diminui o que já
 * estava (cortesia dada pela AMT continua); com estorno, vale só o que está pago. Teste passa a ativa no 1º pagamento.
 */
export function aposPagamentos(
  atual: { status: string; periodo_fim: string | null },
  pagamentos: readonly PagamentoResumo[],
): { status: string; periodo_fim: string | null } {
  const pagos = pagamentos
    .filter((p) => p.status === "pago" && p.periodoAte)
    .map((p) => Date.parse(p.periodoAte!))
    .filter(Number.isFinite);
  const maiorPago = pagos.length ? Math.max(...pagos) : null;
  const houveEstorno = pagamentos.some((p) => p.status === "estornado");
  const atualMs = atual.periodo_fim ? Date.parse(atual.periodo_fim) : NaN;
  let fim = maiorPago;
  if (!houveEstorno && Number.isFinite(atualMs)) fim = Math.max(fim ?? -Infinity, atualMs);
  const status = atual.status === "teste" && maiorPago !== null ? "ativa" : atual.status;
  return { status, periodo_fim: fim === null ? null : new Date(fim).toISOString() };
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// ---------- AMT Pagamentos (núcleo próprio na Efí) ----------
// A assinatura vive no núcleo, que cria a cobrança de cada ciclo; o Assist espelha cada cobrança em `atd_pagamentos`
// (amtpag_cobranca_id) pelo estado que o aviso ou a consulta trazem. Pagou, libera até o vencimento seguinte.

/** O boleto da Efí exige pelo menos R$ 5,00 (a tabela "teste" fica sem boleto). */
export const BOLETO_MINIMO_CENTAVOS = 500;

export type MetodoNucleo = "pix_automatico" | "cartao" | "pix" | "boleto";

export function metodosDoAssist(valorCentavos: number): MetodoNucleo[] {
  return valorCentavos >= BOLETO_MINIMO_CENTAVOS
    ? ["pix_automatico", "cartao", "pix", "boleto"]
    : ["pix_automatico", "cartao", "pix"];
}

/** Vencimento no dia `dia` do mês (o último dia quando ele não existe). */
function noDia(ano: number, mes: number, dia: number): string {
  const d = Math.min(dia, diasNoMes(ano, mes));
  return `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Até quando um ciclo pago libera o robô: o vencimento do ciclo seguinte (no dia da assinatura, como o núcleo calcula:
 * dia 31 volta a ser 31 depois de fevereiro), fim do dia em Brasília.
 */
export function periodoAteNoDia(vencimento: string, ciclo: CicloAtd, dia: number): string {
  const [a, m] = vencimento.split("-").map(Number);
  const total = a * 12 + (m - 1) + (ciclo === "anual" ? 12 : 1);
  const seguinte = noDia(Math.floor(total / 12), (total % 12) + 1, dia);
  return new Date(`${seguinte}T23:59:59-03:00`).toISOString();
}

/**
 * Primeiro vencimento no núcleo, que não aceita data passada: quem paga atrasado (ainda na tolerância) vence hoje, mas o
 * período continua contado do vencimento de verdade (pagar atrasado não ganha dias).
 */
export function primeiroVencimentoNucleo(
  vencimento: string,
  hoje: string,
): { primeiro: string; dia: number } {
  return { primeiro: vencimento < hoje ? hoje : vencimento, dia: Number(vencimento.slice(8, 10)) };
}

/**
 * `ref_externa` da assinatura no núcleo: igual para o mesmo pedido (dois cliques reaproveitam a mesma assinatura);
 * plano, ciclo, valor ou vencimento diferente é outra. `tentativa` entra quando a anterior foi cancelada.
 */
export function refAssinaturaNucleo(
  empresaId: string,
  d: { plano: PlanoAtd; ciclo: CicloAtd; valorCentavos: number; vencimento: string },
  tentativa?: string,
): string {
  const base = `atd:${empresaId}:${d.plano}-${d.ciclo}-${d.valorCentavos}-${d.vencimento}`;
  return tentativa ? `${base}:${tentativa}` : base;
}

export type StatusCobrancaNucleo = "pendente" | "vencida" | "paga" | "cancelada" | "estornada";

/** Situação da fatura pelo estado da cobrança no núcleo (vencida ainda aceita pagamento: fica em aberto). */
export function statusDaCobrancaNucleo(s: StatusCobrancaNucleo): StatusPagamento {
  if (s === "paga") return "pago";
  if (s === "cancelada") return "cancelado";
  if (s === "estornada") return "estornado";
  return "pendente";
}

/** Metadados que o Assist grava na assinatura do núcleo (o núcleo copia para a cobrança de cada ciclo). */
export type MetadadosNucleo = { empresa_id: string; plano: PlanoAtd; ciclo: CicloAtd; dia: number };

const UUID_EMPRESA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê os metadados de uma cobrança do núcleo; null se não é do AMT Assist. */
export function lerMetadadosNucleo(m: unknown): MetadadosNucleo | null {
  const o = (m ?? {}) as Record<string, unknown>;
  const empresa = typeof o.empresa_id === "string" ? o.empresa_id : "";
  const plano = o.plano === "essencial" || o.plano === "profissional" ? o.plano : null;
  const ciclo = o.ciclo === "mensal" || o.ciclo === "anual" ? o.ciclo : null;
  const dia = Number(o.dia);
  if (
    !UUID_EMPRESA.test(empresa) ||
    !plano ||
    !ciclo ||
    !Number.isInteger(dia) ||
    dia < 1 ||
    dia > 31
  )
    return null;
  return { empresa_id: empresa.toLowerCase(), plano, ciclo, dia };
}
