// AMT Atende — mensalidade no Mercado Pago (só no servidor, chave admin). Segredos do Worker: MERCADOPAGO_ACCESS_TOKEN
// (a conta Mercado Pago da AMT) e ATD_MP_WEBHOOK_TOKEN (vai no endereço de aviso de cada fatura; o webhook recusa
// pedido sem ele). Regras em `cobranca.ts`. O pagamento nunca é aceito pelo que chega no webhook: o servidor sempre
// busca o pagamento de novo na API do Mercado Pago, e só vale o que tem `external_reference` de uma fatura nossa.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  aposPagamentos,
  faturaAposPagamentoMp,
  faturaDaReferencia,
  nomeDoPlano,
  periodoAte,
  referenciaFatura,
  type CicloAtd,
  type PagamentoMp,
  type PlanoAtd,
  type StatusPagamento,
} from "./cobranca";

type Sb = SupabaseClient<Database>;
const TEMPO_MS = 20_000;
const API = "https://api.mercadopago.com";
/** Validade do link de pagamento; depois disso, "Pagar" gera outro. */
const LINK_DIAS = 7;

export class ErroMercadoPago extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroMercadoPago";
  }
}

export function cobrancaConfigurada(): boolean {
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

export type DadosFatura = {
  empresaId: string;
  plano: PlanoAtd;
  ciclo: CicloAtd;
  valorCentavos: number;
  vencimento: string;
  email: string | null;
};

/**
 * Link de pagamento da fatura do período: reaproveita a fatura em aberto quando é do mesmo período e valor e o link
 * ainda vale; senão cancela a antiga e cria outra (checkout do Mercado Pago com PIX, cartão e boleto).
 */
export async function linkDaFatura(d: DadosFatura): Promise<string> {
  const sb = await adminSb();
  const agora = new Date();
  const { data: aberta } = await sb
    .from("atd_pagamentos")
    .select("id, plano, ciclo, valor_centavos, vencimento, link, link_expira_em")
    .eq("empresa_id", d.empresaId)
    .eq("status", "pendente")
    .maybeSingle();
  if (
    aberta?.link &&
    aberta.plano === d.plano &&
    aberta.ciclo === d.ciclo &&
    aberta.valor_centavos === d.valorCentavos &&
    aberta.vencimento === d.vencimento &&
    aberta.link_expira_em &&
    Date.parse(aberta.link_expira_em) > agora.getTime() + 3600_000
  )
    return aberta.link;
  if (aberta) await cancelarFaturasAbertas(sb, d.empresaId);

  const { data: nova, error } = await sb
    .from("atd_pagamentos")
    .insert({
      empresa_id: d.empresaId,
      plano: d.plano,
      ciclo: d.ciclo,
      valor_centavos: d.valorCentavos,
      vencimento: d.vencimento,
      periodo_ate: periodoAte(d.vencimento, d.ciclo),
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505")
      throw new Error("Já estamos gerando o pagamento. Tente de novo em instantes.");
    throw new Error(error.message);
  }

  try {
    const expira = new Date(agora.getTime() + LINK_DIAS * 86400_000).toISOString();
    const token = process.env.ATD_MP_WEBHOOK_TOKEN?.trim() ?? "";
    const base = urlPublica();
    const pref = await mp<{ id: string; init_point: string }>(
      "POST",
      "/checkout/preferences",
      {
        items: [
          {
            id: `atd-${d.plano}-${d.ciclo}`,
            title: `AMT Atende — ${nomeDoPlano(d.plano, d.ciclo)}`,
            quantity: 1,
            currency_id: "BRL",
            unit_price: d.valorCentavos / 100,
          },
        ],
        payer: d.email ? { email: d.email } : undefined,
        external_reference: referenciaFatura(nova.id),
        notification_url: `${base}/api/public/atendimento/mercadopago?t=${encodeURIComponent(token)}`,
        back_urls: {
          success: `${base}/atendimento/assinatura?pagamento=ok`,
          pending: `${base}/atendimento/assinatura?pagamento=pendente`,
          failure: `${base}/atendimento/assinatura`,
        },
        auto_return: "approved",
        // Anual pode parcelar no cartão (os juros do parcelamento ficam com quem paga).
        payment_methods: { installments: d.ciclo === "anual" ? 12 : 1 },
        statement_descriptor: "AMT ATENDE",
        expires: true,
        expiration_date_to: expira,
        metadata: { empresa_id: d.empresaId, sistema: "amt_atende" },
      },
      `atd-fatura-${nova.id}`,
    );
    const { error: e } = await sb
      .from("atd_pagamentos")
      .update({ mp_preferencia_id: pref.id, link: pref.init_point, link_expira_em: expira })
      .eq("id", nova.id);
    if (e) throw new Error(e.message);
    return pref.init_point;
  } catch (e) {
    // Sem link, a fatura não serve: sai, para o próximo clique criar outra.
    await sb.from("atd_pagamentos").delete().eq("id", nova.id).eq("status", "pendente");
    throw e;
  }
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Aviso do Mercado Pago (webhook ou IPN) de uma fatura do AMT Atende. Exige o token do endereço; o pagamento é buscado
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
