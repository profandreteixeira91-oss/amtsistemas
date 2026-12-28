// AMT Assist — mensalidade (só no servidor, chave admin). Regras em `cobranca.ts`.
// Desde 28/12/2026 (decisão do dono): pela AMT Pagamentos, o núcleo próprio na Efí (`@/lib/amt-pagamentos.server`,
// segredo AMTPAG_SEGREDO). A assinatura vive no núcleo; cada cobrança dele vira uma fatura em `atd_pagamentos`
// (amtpag_cobranca_id), sempre pelo estado que o aviso assinado ou a consulta ao núcleo trazem.
// Mercado Pago (como era, 26/12/2026): fica só para as faturas antigas ainda abertas ou pagas. Segredos
// MERCADOPAGO_ACCESS_TOKEN e ATD_MP_WEBHOOK_TOKEN (vai no endereço de aviso de cada fatura; o webhook recusa pedido
// sem ele). O pagamento nunca é aceito pelo que chega no webhook: o servidor busca de novo na API do Mercado Pago, e só
// vale o que tem `external_reference` de uma fatura nossa.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  ErroAmtPagamentos,
  amtPagamentos,
  amtPagamentosConfigurado,
  avisoValido,
  type AssinaturaAmtPag,
  type AvisoAmtPag,
  type CheckoutAmtPag,
  type CobrancaAmtPag,
} from "@/lib/amt-pagamentos.server";
import {
  aposPagamentos,
  faturaAposPagamentoMp,
  faturaDaReferencia,
  hojeBrasilia,
  lerMetadadosNucleo,
  metodosDoAssist,
  nomeDoPlano,
  periodoAteNoDia,
  primeiroVencimentoNucleo,
  refAssinaturaNucleo,
  referenciaFatura,
  statusDaCobrancaNucleo,
  type CicloAtd,
  type MetadadosNucleo,
  type PagamentoMp,
  type PlanoAtd,
  type StatusPagamento,
} from "./cobranca";

type Sb = SupabaseClient<Database>;
const TEMPO_MS = 20_000;
const API = "https://api.mercadopago.com";

export class ErroMercadoPago extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroMercadoPago";
  }
}

/** A cobrança nova sai pela AMT Pagamentos. */
export function cobrancaConfigurada(): boolean {
  return amtPagamentosConfigurado();
}

/** Mercado Pago, só para conferir as faturas antigas. */
function mercadoPagoConfigurado(): boolean {
  return Boolean(
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() && process.env.ATD_MP_WEBHOOK_TOKEN?.trim(),
  );
}

async function mp<T = unknown>(
  metodo: string,
  caminho: string,
  corpo?: unknown,
  idempotencia?: string,
): Promise<T> {
  const chave = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!chave) throw new ErroMercadoPago(503, "A cobrança ainda não está configurada.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEMPO_MS);
  try {
    const res = await fetch(`${API}${caminho}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${chave}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(idempotencia ? { "X-Idempotency-Key": idempotencia } : {}),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    const texto = await res.text();
    let dados: unknown = null;
    try {
      dados = texto ? JSON.parse(texto) : null;
    } catch {
      dados = null;
    }
    if (!res.ok) {
      const d = dados as { message?: string; cause?: { description?: string }[] } | null;
      throw new ErroMercadoPago(
        res.status,
        d?.cause?.[0]?.description || d?.message || `Mercado Pago ${res.status}`,
      );
    }
    return dados as T;
  } catch (e) {
    if (e instanceof ErroMercadoPago) throw e;
    const nome = (e as { name?: string })?.name;
    throw new ErroMercadoPago(
      502,
      nome === "AbortError" ? "O Mercado Pago não respondeu a tempo." : String(e),
    );
  } finally {
    clearTimeout(timer);
  }
}

async function adminSb(): Promise<Sb> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as Sb;
}

function urlPublica(): string {
  return (process.env.ATD_PUBLIC_URL?.trim() || "https://amtsistemas.com.br").replace(/\/+$/, "");
}

/** Recalcula até quando a empresa está paga, a partir das faturas pagas e estornadas. */
async function recalcularAssinatura(sb: Sb, empresaId: string): Promise<void> {
  const [{ data: a, error }, { data: faturas }] = await Promise.all([
    sb.from("atd_assinaturas").select("status, periodo_fim").eq("empresa_id", empresaId).single(),
    sb.from("atd_pagamentos").select("status, periodo_ate").eq("empresa_id", empresaId),
  ]);
  if (error) throw new Error(error.message);
  const novo = aposPagamentos(
    a,
    (faturas ?? []).map((f) => ({
      status: f.status as StatusPagamento,
      periodoAte: f.periodo_ate,
    })),
  );
  if (novo.status !== a.status || novo.periodo_fim !== a.periodo_fim) {
    const { error: e } = await sb
      .from("atd_assinaturas")
      .update({ status: novo.status, periodo_fim: novo.periodo_fim })
      .eq("empresa_id", empresaId);
    if (e) throw new Error(e.message);
  }
}

/** Aplica um pagamento já buscado na API. Devolve se mudou alguma fatura. */
async function aplicarPagamento(sb: Sb, pagamento: PagamentoMp): Promise<boolean> {
  const faturaId = faturaDaReferencia(pagamento.external_reference);
  if (!faturaId) return false;
  const { data: f } = await sb
    .from("atd_pagamentos")
    .select("id, empresa_id, status, valor_centavos, mp_pagamento_id")
    .eq("id", faturaId)
    .maybeSingle();
  if (!f) return false;
  const mudanca = faturaAposPagamentoMp(
    {
      status: f.status as StatusPagamento,
      valor_centavos: f.valor_centavos,
      mp_pagamento_id: f.mp_pagamento_id,
    },
    pagamento,
  );
  if (!mudanca) {
    // Pagou duas vezes a mesma fatura: o segundo pagamento fica para a AMT devolver no Mercado Pago.
    if (
      pagamento.status === "approved" &&
      f.status === "pago" &&
      f.mp_pagamento_id !== String(pagamento.id)
    )
      console.error("[atendimento] fatura paga duas vezes", f.id, pagamento.id);
    return false;
  }
  // Só muda se a fatura ainda está como foi lida (dois avisos ao mesmo tempo não aplicam duas vezes).
  const { data: mudou, error } = await sb
    .from("atd_pagamentos")
    .update(mudanca)
    .eq("id", f.id)
    .eq("status", f.status)
    .select("id");
  if (error) throw new Error(error.message);
  if (!mudou?.length) return false;
  await recalcularAssinatura(sb, f.empresa_id);
  return true;
}

async function pagamentosDaFatura(faturaId: string): Promise<PagamentoMp[]> {
  const ref = encodeURIComponent(referenciaFatura(faturaId));
  const r = await mp<{ results?: PagamentoMp[] }>(
    "GET",
    `/v1/payments/search?external_reference=${ref}&sort=date_created&criteria=asc&limit=30`,
  );
  return r.results ?? [];
}

/**
 * Confere no Mercado Pago as faturas recentes da empresa (cobre um aviso perdido, e um estorno). Chamado ao abrir a
 * tela da assinatura.
 */
export async function sincronizarEmpresa(empresaId: string): Promise<void> {
  if (amtPagamentosConfigurado()) await sincronizarNucleo(empresaId);
  if (!mercadoPagoConfigurado()) return;
  const sb = await adminSb();
  const desde = new Date(Date.now() - 20 * 86400_000).toISOString();
  const { data: faturas } = await sb
    .from("atd_pagamentos")
    .select("id")
    .eq("empresa_id", empresaId)
    .in("status", ["pendente", "cancelado", "pago"])
    .not("mp_preferencia_id", "is", null)
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(3);
  for (const f of faturas ?? []) {
    for (const p of await pagamentosDaFatura(f.id)) await aplicarPagamento(sb, p);
  }
}

/** Cancela as faturas em aberto da empresa e vence o link delas no Mercado Pago (o que já foi pago continua valendo). */
export async function cancelarFaturasAbertas(sb: Sb, empresaId: string): Promise<void> {
  const { data: abertas } = await sb
    .from("atd_pagamentos")
    .update({ status: "cancelado" })
    .eq("empresa_id", empresaId)
    .eq("status", "pendente")
    .is("amtpag_cobranca_id", null)
    .select("mp_preferencia_id");
  const agora = new Date().toISOString();
  for (const a of abertas ?? []) {
    if (!a.mp_preferencia_id) continue;
    await mp("PUT", `/checkout/preferences/${encodeURIComponent(a.mp_preferencia_id)}`, {
      expires: true,
      expiration_date_to: agora,
    }).catch((e) => console.error("[atendimento] vencer link", e instanceof Error ? e.message : e));
  }
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Aviso do Mercado Pago (webhook ou IPN) de uma fatura do AMT Assist. Exige o token do endereço; o pagamento é buscado
 * de novo na API. Aviso que não é de pagamento, ou de pagamento que não é nosso, volta 200 (a conta é compartilhada);
 * só falha passageira devolve 500, para o Mercado Pago mandar de novo.
 */
export async function processarWebhookMercadoPago(
  token: string | null,
  url: URL,
  payload: unknown,
): Promise<{ status: number; corpo: Record<string, unknown> }> {
  const esperado = process.env.ATD_MP_WEBHOOK_TOKEN?.trim();
  if (!esperado || !token || !iguais(token, esperado)) return { status: 401, corpo: { ok: false } };

  const p = (payload ?? {}) as { type?: unknown; topic?: unknown; data?: { id?: unknown } };
  const q = url.searchParams;
  const tipo = String(p.type ?? p.topic ?? q.get("type") ?? q.get("topic") ?? "");
  const id = String(p.data?.id ?? q.get("data.id") ?? q.get("id") ?? "");
  if (tipo !== "payment" || !/^\d{1,20}$/.test(id))
    return { status: 200, corpo: { ok: true, ignorado: true } };

  try {
    const pagamento = await mp<PagamentoMp>("GET", `/v1/payments/${id}`);
    const aplicado = await aplicarPagamento(await adminSb(), pagamento);
    return { status: 200, corpo: { ok: true, aplicado } };
  } catch (e) {
    if (e instanceof ErroMercadoPago && e.status === 404)
      return { status: 200, corpo: { ok: true, ignorado: true } };
    console.error("[atendimento] webhook mercado pago", id, e instanceof Error ? e.message : e);
    return { status: 500, corpo: { ok: false } };
  }
}

// ---------- AMT Pagamentos (núcleo) ----------

/** Página do checkout do Assist (o token é a única credencial dela). */
export function urlDoCheckout(token: string): string {
  return `/atendimento/pagar?t=${encodeURIComponent(token)}`;
}

/**
 * Espelha uma cobrança do núcleo em `atd_pagamentos` pelo estado atual dela (o aviso e a consulta trazem o estado de
 * agora, então repetir ou chegar fora de ordem não estraga nada). Cobrança que não é do Assist é ignorada.
 * `periodoAte` só vale na criação (a primeira cobrança de quem pagou atrasado conta do vencimento de verdade).
 */
async function aplicarCobrancaNucleo(
  sb: Sb,
  c: CobrancaAmtPag,
  opcoes: { periodoAte?: string; meta?: MetadadosNucleo } = {},
  tentativa = 0,
): Promise<boolean> {
  const meta = opcoes.meta ?? lerMetadadosNucleo(c.metadados);
  if (!meta) return false;
  const campos = {
    status: statusDaCobrancaNucleo(c.status),
    forma: c.metodo_pago,
    pago_em: c.pago_em,
    valor_centavos: c.valor_centavos,
    vencimento: c.vencimento,
  };
  const { data: f, error: e1 } = await sb
    .from("atd_pagamentos")
    .select("id, empresa_id, status, forma, pago_em, valor_centavos, vencimento")
    .eq("amtpag_cobranca_id", c.id)
    .maybeSingle();
  if (e1) throw new Error(e1.message);
  if (!f) {
    const { error } = await sb.from("atd_pagamentos").insert({
      empresa_id: meta.empresa_id,
      plano: meta.plano,
      ciclo: meta.ciclo,
      periodo_ate: opcoes.periodoAte ?? periodoAteNoDia(c.vencimento, meta.ciclo, meta.dia),
      amtpag_cobranca_id: c.id,
      ...campos,
    });
    if (error) {
      // Dois avisos ao mesmo tempo: o outro gravou primeiro, então atualiza a linha dele.
      if (error.code === "23505" && tentativa === 0) return aplicarCobrancaNucleo(sb, c, opcoes, 1);
      // Empresa excluída: nada a espelhar.
      if (error.code === "23503") return false;
      throw new Error(error.message);
    }
  } else {
    const igual =
      f.status === campos.status &&
      f.forma === campos.forma &&
      (f.pago_em ? Date.parse(f.pago_em) : null) ===
        (campos.pago_em ? Date.parse(campos.pago_em) : null) &&
      f.valor_centavos === campos.valor_centavos &&
      f.vencimento === campos.vencimento;
    if (igual) return false;
    const { error } = await sb.from("atd_pagamentos").update(campos).eq("id", f.id);
    if (error) throw new Error(error.message);
  }
  await recalcularAssinatura(sb, meta.empresa_id);
  return true;
}

/** Confere no núcleo as faturas em aberto da empresa (cobre um aviso perdido). */
async function sincronizarNucleo(empresaId: string): Promise<void> {
  const sb = await adminSb();
  const { data: abertas } = await sb
    .from("atd_pagamentos")
    .select("amtpag_cobranca_id")
    .eq("empresa_id", empresaId)
    .eq("status", "pendente")
    .not("amtpag_cobranca_id", "is", null)
    .order("vencimento", { ascending: false })
    .limit(4);
  for (const f of abertas ?? []) {
    const r = await amtPagamentos<{ cobranca: CobrancaAmtPag }>(
      "GET",
      `/v1/cobrancas/${encodeURIComponent(f.amtpag_cobranca_id!)}`,
    );
    await aplicarCobrancaNucleo(sb, r.cobranca);
  }
}

export type DadosAssinaturaNucleo = {
  empresaId: string;
  plano: PlanoAtd;
  ciclo: CicloAtd;
  valorCentavos: number;
  /** Vencimento do próximo período (pode ter passado, dentro da tolerância). */
  vencimento: string;
  email: string | null;
};

type RespostaAssinatura = {
  assinatura: AssinaturaAmtPag;
  cobranca: CobrancaAmtPag | null;
  checkout: CheckoutAmtPag | null;
};

/**
 * Link do checkout da próxima mensalidade. Reaproveita a assinatura do núcleo quando é do mesmo plano, ciclo e valor;
 * senão cancela a antiga (e o Pix Automático dela) e cria outra a partir do próximo vencimento.
 */
export async function linkDoNucleo(d: DadosAssinaturaNucleo): Promise<string> {
  const sb = await adminSb();
  const { data: a, error } = await sb
    .from("atd_assinaturas")
    .select("amtpag_assinatura_id, documento")
    .eq("empresa_id", d.empresaId)
    .single();
  if (error) throw new Error(error.message);

  if (a.amtpag_assinatura_id) {
    const id = encodeURIComponent(a.amtpag_assinatura_id);
    const { assinatura: atual } = await amtPagamentos<{ assinatura: AssinaturaAmtPag }>(
      "GET",
      `/v1/assinaturas/${id}`,
    );
    const meta = lerMetadadosNucleo(atual.metadados);
    const mesma =
      atual.status !== "cancelada" &&
      atual.valor_centavos === d.valorCentavos &&
      atual.periodicidade === d.ciclo &&
      meta?.plano === d.plano &&
      meta.empresa_id === d.empresaId;
    if (mesma) {
      const r = await amtPagamentos<{ cobranca: CobrancaAmtPag | null; checkout: CheckoutAmtPag }>(
        "POST",
        `/v1/assinaturas/${id}/checkout`,
      );
      return urlDoCheckout(r.checkout.token);
    }
    if (atual.status !== "cancelada") await cancelarNoNucleo(d.empresaId);
  }

  // Fatura antiga do Mercado Pago em aberto sai (o que já foi pago continua valendo).
  await cancelarFaturasAbertas(sb, d.empresaId);

  const { data: e } = await sb
    .from("empresas")
    .select("nome_fantasia, razao_social, email")
    .eq("id", d.empresaId)
    .maybeSingle();
  const { primeiro, dia } = primeiroVencimentoNucleo(d.vencimento, hojeBrasilia(new Date()));
  const meta: MetadadosNucleo = { empresa_id: d.empresaId, plano: d.plano, ciclo: d.ciclo, dia };
  const nome = (e?.nome_fantasia || e?.razao_social || "").trim();
  const documento = (a.documento ?? "").replace(/\D/g, "");
  const email = (d.email ?? e?.email ?? "").trim();
  const corpo = {
    ref_externa: refAssinaturaNucleo(d.empresaId, d),
    cliente: {
      ref_externa: `atd:${d.empresaId}`,
      ...(nome.length >= 2 ? { nome: nome.slice(0, 120) } : {}),
      ...(documento.length === 11 || documento.length === 14 ? { documento } : {}),
      ...(email ? { email } : {}),
    },
    descricao: `AMT Assist ${nomeDoPlano(d.plano, d.ciclo)}`,
    valor_centavos: d.valorCentavos,
    periodicidade: d.ciclo,
    primeiro_vencimento: primeiro,
    dia_vencimento: dia,
    metodos: metodosDoAssist(d.valorCentavos),
    retorno_url: `${urlPublica()}/atendimento/assinatura?pagamento=ok`,
    metadados: meta,
  };
  let r: RespostaAssinatura;
  try {
    r = await amtPagamentos<RespostaAssinatura>("POST", "/v1/assinaturas", corpo);
  } catch (erro) {
    // A mesma assinatura já foi cancelada (voltou ao mesmo plano): outra referência.
    if (!(erro instanceof ErroAmtPagamentos && erro.codigo === "ref_externa_em_uso")) throw erro;
    corpo.ref_externa = refAssinaturaNucleo(d.empresaId, d, Date.now().toString(36));
    r = await amtPagamentos<RespostaAssinatura>("POST", "/v1/assinaturas", corpo);
  }
  const { error: e2 } = await sb
    .from("atd_assinaturas")
    .update({ amtpag_assinatura_id: r.assinatura.id })
    .eq("empresa_id", d.empresaId);
  if (e2) throw new Error(e2.message);
  if (r.cobranca)
    await aplicarCobrancaNucleo(sb, r.cobranca, {
      meta,
      periodoAte: periodoAteNoDia(d.vencimento, d.ciclo, dia),
    });
  if (!r.checkout) throw new Error("O serviço de pagamentos não devolveu o checkout.");
  return urlDoCheckout(r.checkout.token);
}

/** Cancela a assinatura no núcleo (cancela também o Pix Automático no banco) e as faturas dela em aberto. */
export async function cancelarNoNucleo(empresaId: string): Promise<void> {
  const sb = await adminSb();
  const { data: a } = await sb
    .from("atd_assinaturas")
    .select("amtpag_assinatura_id")
    .eq("empresa_id", empresaId)
    .maybeSingle();
  if (!a?.amtpag_assinatura_id) return;
  try {
    await amtPagamentos(
      "POST",
      `/v1/assinaturas/${encodeURIComponent(a.amtpag_assinatura_id)}/cancelar`,
    );
  } catch (e) {
    if (!(e instanceof ErroAmtPagamentos && e.status === 404)) throw e;
  }
  const { error } = await sb
    .from("atd_pagamentos")
    .update({ status: "cancelado" })
    .eq("empresa_id", empresaId)
    .eq("status", "pendente")
    .not("amtpag_cobranca_id", "is", null);
  if (error) throw new Error(error.message);
}

/**
 * Aviso assinado do núcleo (`/api/public/atendimento/amtpag`). Sem assinatura válida, 401. Aplica o estado da cobrança
 * que vem nele; o que não é do Assist volta 200. Só falha passageira devolve 500, para o núcleo mandar de novo.
 */
export async function processarAvisoNucleo(
  data: string | null,
  assinatura: string | null,
  corpo: string,
): Promise<{ status: number; corpo: Record<string, unknown> }> {
  if (!(await avisoValido(data, assinatura, corpo))) return { status: 401, corpo: { ok: false } };
  let aviso: AvisoAmtPag;
  try {
    aviso = JSON.parse(corpo) as AvisoAmtPag;
  } catch {
    return { status: 400, corpo: { ok: false } };
  }
  if (aviso.tipo === "cobranca.pagamento_extra")
    // Pagaram de novo uma cobrança já paga ou cancelada: a AMT devolve pela central da AMT Pagamentos.
    console.error("[atendimento] pagamento a mais no núcleo", aviso.cobranca?.id);
  const meta = aviso.cobranca ? lerMetadadosNucleo(aviso.cobranca.metadados) : null;
  if (!aviso.cobranca || !meta) return { status: 200, corpo: { ok: true, ignorado: true } };
  try {
    const aplicado = await aplicarCobrancaNucleo(await adminSb(), aviso.cobranca, { meta });
    return { status: 200, corpo: { ok: true, aplicado } };
  } catch (e) {
    console.error("[atendimento] aviso do núcleo", aviso.id, e instanceof Error ? e.message : e);
    return { status: 500, corpo: { ok: false } };
  }
}
