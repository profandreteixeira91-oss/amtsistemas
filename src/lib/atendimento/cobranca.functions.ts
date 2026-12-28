// AMT Assist — tela da assinatura (/atendimento/assinatura). Toda a equipe vê; só o admin assina, paga e cancela.
// "Assinar" escolhe plano e ciclo e abre o checkout da AMT Pagamentos (/atendimento/pagar): Pix Automático, cartão, PIX
// ou boleto; a assinatura fica no núcleo, que cobra cada ciclo (`linkDoNucleo`). Valor sempre de `precoDoPlano`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { acessoDaAssinatura, type Acesso, type StatusAssinatura } from "./assinatura";
import {
  DIAS_AVISO_FATURA,
  MESES_PAGOS_NO_ANUAL,
  PLANOS_ATD,
  hojeBrasilia,
  precoDoPlano,
  proximoVencimento,
  tabelaParaAssinar,
  type CicloAtd,
  type PlanoAtd,
  type StatusPagamento,
} from "./cobranca";
import { exigeAdmin, minhaEmpresa } from "./empresa";

export type PagamentoTela = {
  id: string;
  valorCentavos: number;
  status: StatusPagamento;
  forma: string | null;
  vencimento: string;
  pagoEm: string | null;
};

export type AssinaturaTela = {
  admin: boolean;
  cobrancaPronta: boolean;
  plano: PlanoAtd;
  ciclo: CicloAtd;
  status: StatusAssinatura;
  acesso: Acesso;
  testeFim: string;
  periodoFim: string | null;
  /** Já escolheu o plano (assinou). */
  assinada: boolean;
  /** Valor da próxima fatura (o da assinatura; sem assinatura, null). */
  valorCentavos: number | null;
  /** Vencimento da próxima fatura (AAAA-MM-DD). */
  proximoVencimento: string;
  /** A próxima fatura já está perto de vencer (ou venceu): a tela chama para pagar. */
  hora: boolean;
  /** Preços da tabela atual, para quem vai assinar. */
  precos: Record<PlanoAtd, { mensal: number; anual: number }>;
  mesesPagosNoAnual: number;
  pagamentos: PagamentoTela[];
};

const servidor = () => import("./cobranca.server");

async function adminSb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function mensagemErro(e: unknown): string {
  if (e instanceof Error && e.name === "ErroAmtPagamentos") {
    const st = (e as Error & { status?: number }).status ?? 0;
    return st >= 500
      ? "O serviço de pagamentos não respondeu agora. Tente de novo em instantes."
      : `O pagamento foi recusado: ${e.message}`;
  }
  return e instanceof Error ? e.message : "Não foi possível falar com o serviço de pagamentos.";
}

export const atdObterAssinatura = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AssinaturaTela> => {
    const emp = await minhaEmpresa(context);
    const srv = await servidor();
    const cobrancaPronta = srv.cobrancaConfigurada();
    // Confere no núcleo (e no Mercado Pago, faturas antigas) antes de mostrar: cobre um aviso perdido. Falhou, mostra o
    // que está gravado.
    await srv.sincronizarEmpresa(emp.empresaId).catch((e) => {
      console.error("[atendimento] sincronizar assinatura", e instanceof Error ? e.message : e);
    });

    const [{ data: a, error }, { data: pags }] = await Promise.all([
      context.supabase
        .from("atd_assinaturas")
        .select(
          "plano, ciclo, status, teste_fim, periodo_fim, valor_centavos, assinada_em, tabela_preco",
        )
        .eq("empresa_id", emp.empresaId)
        .single(),
      context.supabase
        .from("atd_pagamentos")
        .select("id, valor_centavos, status, forma, vencimento, pago_em")
        .eq("empresa_id", emp.empresaId)
        .neq("status", "cancelado")
        .order("vencimento", { ascending: false })
        .limit(24),
    ]);
    if (error) throw new Error(error.message);
    const agora = new Date();
    const status = a.status as StatusAssinatura;
    const plano = a.plano as PlanoAtd;
    const ciclo = a.ciclo as CicloAtd;
    const venc = proximoVencimento({ ...a, status }, agora);
    // Preços que a empresa paga se assinar ou trocar agora (a tabela dela; a atual para quem ainda não assinou).
    const tabela = tabelaParaAssinar(a);
    const precos = Object.fromEntries(
      PLANOS_ATD.map((p) => [
        p.id,
        {
          mensal: precoDoPlano(tabela, p.id, "mensal"),
          anual: precoDoPlano(tabela, p.id, "anual"),
        },
      ]),
    ) as AssinaturaTela["precos"];
    const assinada = Boolean(a.assinada_em);
    return {
      admin: emp.admin,
      cobrancaPronta,
      plano,
      ciclo,
      status,
      acesso: acessoDaAssinatura({ ...a, status }, agora),
      testeFim: a.teste_fim,
      periodoFim: a.periodo_fim,
      assinada,
      valorCentavos: assinada
        ? (a.valor_centavos ?? precoDoPlano(a.tabela_preco, plano, ciclo))
        : null,
      proximoVencimento: venc,
      hora: venc <= somarDias(hojeBrasilia(agora), DIAS_AVISO_FATURA),
      precos,
      mesesPagosNoAnual: MESES_PAGOS_NO_ANUAL,
      pagamentos: (pags ?? []).map((p) => ({
        id: p.id,
        valorCentavos: p.valor_centavos,
        status: p.status as StatusPagamento,
        forma: p.forma,
        vencimento: p.vencimento,
        pagoEm: p.pago_em,
      })),
    };
  });

function somarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** E-mail que vai preenchido no checkout: o da empresa, senão o de quem está pagando. */
async function emailDoPagador(empresaId: string, userId: string): Promise<string | null> {
  const sb = await adminSb();
  const { data: e } = await sb.from("empresas").select("email").eq("id", empresaId).maybeSingle();
  if (e?.email) return e.email;
  const { data: u } = await sb.auth.admin.getUserById(userId);
  return u?.user?.email ?? null;
}

/** Link da fatura do próximo período (cria ou reaproveita). */
async function linkDoProximo(empresaId: string, userId: string): Promise<string> {
  const sb = await adminSb();
  const { data: a, error } = await sb
    .from("atd_assinaturas")
    .select(
      "plano, ciclo, status, teste_fim, periodo_fim, valor_centavos, tabela_preco, assinada_em",
    )
    .eq("empresa_id", empresaId)
    .single();
  if (error) throw new Error(error.message);
  if (!a.assinada_em) throw new Error("Escolha um plano antes de pagar.");
  const plano = a.plano as PlanoAtd;
  const ciclo = a.ciclo as CicloAtd;
  const srv = await servidor();
  return srv.linkDoNucleo({
    empresaId,
    plano,
    ciclo,
    valorCentavos: a.valor_centavos ?? precoDoPlano(a.tabela_preco, plano, ciclo),
    vencimento: proximoVencimento(a, new Date()),
    email: await emailDoPagador(empresaId, userId),
  });
}

const PLANOS_DISPONIVEIS = PLANOS_ATD.filter((p) => p.disponivel).map((p) => p.id) as [
  PlanoAtd,
  ...PlanoAtd[],
];

/**
 * Escolhe (ou troca) plano e ciclo e devolve o link da próxima fatura. Quem já assinou mantém a tabela de preço em que
 * entrou; quem assina de novo depois de cancelar entra na tabela atual. A troca vale a partir da próxima fatura.
 */
export const atdAssinar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ plano: z.enum(PLANOS_DISPONIVEIS), ciclo: z.enum(["mensal", "anual"]) }).parse(d),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: true; link: string | null } | { ok: false; erro: string }> => {
      const emp = await minhaEmpresa(context);
      exigeAdmin(emp);
      const srv = await servidor();
      if (!srv.cobrancaConfigurada())
        return { ok: false, erro: "A cobrança ainda não está configurada pela AMT." };
      const sb = await adminSb();
      const agora = new Date();
      const { data: a, error: e1 } = await sb
        .from("atd_assinaturas")
        .select("status, teste_fim, periodo_fim, assinada_em, tabela_preco")
        .eq("empresa_id", emp.empresaId)
        .single();
      if (e1) return { ok: false, erro: e1.message };

      const tabela = tabelaParaAssinar(a);
      // Quem volta depois de cancelar: ainda no teste, segue no teste; senão, ativa (o pago até continua valendo).
      const aindaNoTeste = !a.periodo_fim && Date.parse(a.teste_fim) > agora.getTime();
      const { error } = await sb
        .from("atd_assinaturas")
        .update({
          plano: data.plano,
          ciclo: data.ciclo,
          tabela_preco: tabela,
          valor_centavos: precoDoPlano(tabela, data.plano, data.ciclo),
          assinada_em: a.assinada_em ?? agora.toISOString(),
          cancelada_em: null,
          status: a.status === "cancelada" ? (aindaNoTeste ? "teste" : "ativa") : a.status,
        })
        .eq("empresa_id", emp.empresaId);
      if (error) return { ok: false, erro: error.message };
      await sb.from("auditoria").insert({
        empresa_id: emp.empresaId,
        user_id: context.userId,
        acao: a.assinada_em ? "atd_trocou_plano" : "atd_assinou",
        entidade: "atd_assinaturas",
        entidade_id: emp.empresaId,
        detalhes: { plano: data.plano, ciclo: data.ciclo },
      });
      try {
        return { ok: true, link: await linkDoProximo(emp.empresaId, context.userId) };
      } catch (e) {
        // A assinatura ficou gravada; o link sai depois pelo botão "Pagar".
        console.error("[atendimento] link da fatura", e instanceof Error ? e.message : e);
        return { ok: true, link: null };
      }
    },
  );

export const atdPagar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ ok: true; link: string } | { ok: false; erro: string }> => {
      const emp = await minhaEmpresa(context);
      exigeAdmin(emp);
      const srv = await servidor();
      if (!srv.cobrancaConfigurada())
        return { ok: false, erro: "A cobrança ainda não está configurada pela AMT." };
      try {
        return { ok: true, link: await linkDoProximo(emp.empresaId, context.userId) };
      } catch (e) {
        return { ok: false, erro: mensagemErro(e) };
      }
    },
  );

/** Cancela a assinatura (a fatura em aberto sai). O robô responde até o fim do que já foi pago. */
export const atdCancelarAssinatura = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true } | { ok: false; erro: string }> => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const srv = await servidor();
    const sb = await adminSb();
    const { data: a } = await sb
      .from("atd_assinaturas")
      .select("assinada_em")
      .eq("empresa_id", emp.empresaId)
      .single();
    if (!a?.assinada_em) return { ok: false, erro: "Não há assinatura para cancelar." };
    try {
      await srv.cancelarNoNucleo(emp.empresaId);
      await srv.cancelarFaturasAbertas(sb, emp.empresaId);
    } catch (e) {
      return { ok: false, erro: mensagemErro(e) };
    }
    const { error } = await sb
      .from("atd_assinaturas")
      .update({ status: "cancelada", cancelada_em: new Date().toISOString(), assinada_em: null })
      .eq("empresa_id", emp.empresaId);
    if (error) return { ok: false, erro: error.message };
    await sb.from("auditoria").insert({
      empresa_id: emp.empresaId,
      user_id: context.userId,
      acao: "atd_cancelou",
      entidade: "atd_assinaturas",
      entidade_id: emp.empresaId,
    });
    return { ok: true };
  });
