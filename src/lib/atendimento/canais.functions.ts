// AMT Atende — canais da empresa (WhatsApp por QR Code, pela Evolution). Uma instância por empresa
// (`instanciaDaEmpresa`); o webhook dela aponta para /api/public/atendimento/whatsapp/<canal> com o segredo do canal
// no cabeçalho x-atd-token. Canal e segredo são gravados com a chave admin (a RLS não deixa o painel gravar);
// quem pede é sempre o admin da empresa logado.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { acessoDaAssinatura, type StatusAssinatura } from "./assinatura";
import { exigeAdmin, minhaEmpresa } from "./empresa";
import { instanciaDaEmpresa } from "./whatsapp";

export type StatusCanal = "desconectado" | "conectando" | "conectado" | "erro";

export type CanaisEmpresa = {
  admin: boolean;
  /** O servidor do WhatsApp está configurado (segredos do Worker). */
  servidorPronto: boolean;
  fluxosAtivos: number;
  /** Horas que o robô fica quieto depois que a equipe responde pelo celular. */
  horasPausa: number;
  whatsapp: {
    id: string;
    status: StatusCanal;
    numero: string | null;
    atualizadoEm: string | null;
  } | null;
};

type Ctx = Parameters<typeof minhaEmpresa>[0];

/** Só no servidor (dentro dos handlers): fica fora do pacote do navegador. */
const evolution = () => import("./evolution.server");

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function mensagemErro(e: unknown): string {
  if (e instanceof Error && e.name === "ErroEvolution" && "status" in e) {
    if (e.status === 503 || e.status === 502) return e.message;
    return `O WhatsApp recusou: ${e.message}`;
  }
  return e instanceof Error ? e.message : "Não foi possível falar com o servidor do WhatsApp.";
}

async function canalWhatsApp(empresaId: string) {
  const sb = await admin();
  const { data, error } = await sb
    .from("atd_canais")
    .select("id, status, identificador, externo_id, ultimo_status_em")
    .eq("empresa_id", empresaId)
    .eq("tipo", "whatsapp")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export const atdCanais = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CanaisEmpresa> => {
    const emp = await minhaEmpresa(context);
    const { data: canal, error } = await context.supabase
      .from("atd_canais")
      .select("id, status, identificador, ultimo_status_em")
      .eq("empresa_id", emp.empresaId)
      .eq("tipo", "whatsapp")
      .maybeSingle();
    if (error) throw new Error(error.message);
    const { count } = await context.supabase
      .from("atd_fluxos")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", emp.empresaId)
      .eq("ativo", true);
    const { data: cfg } = await context.supabase
      .from("atd_config")
      .select("devolver_ao_robo_apos_horas")
      .eq("empresa_id", emp.empresaId)
      .maybeSingle();
    return {
      admin: emp.admin,
      servidorPronto: (await evolution()).configEvolution() !== null,
      fluxosAtivos: count ?? 0,
      horasPausa: cfg?.devolver_ao_robo_apos_horas ?? 12,
      whatsapp: canal
        ? {
            id: canal.id,
            status: canal.status as StatusCanal,
            numero: canal.identificador,
            atualizadoEm: canal.ultimo_status_em,
          }
        : null,
    };
  });

async function exigeAssinatura(ctx: Ctx, empresaId: string) {
  const { data } = await ctx.supabase
    .from("atd_assinaturas")
    .select("status, teste_fim, periodo_fim, assinada_em")
    .eq("empresa_id", empresaId)
    .maybeSingle();
  const acesso = acessoDaAssinatura(
    data ? { ...data, status: data.status as StatusAssinatura } : null,
    new Date(),
  );
  if (!acesso.liberado) throw new Error(acesso.aviso ?? "A assinatura não está ativa.");
}

/** Com DDI: 10–11 dígitos do Brasil ganham o 55. */
export function numeroComDdi(v: string): string | null {
  const d = v.replace(/\D/g, "");
  const n = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return n.length >= 12 && n.length <= 15 ? n : null;
}

export const atdConectarWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ numero: z.string().max(30).optional() }).parse(d ?? {}),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<
      { ok: true; qr: string | null; codigo: string | null } | { ok: false; erro: string }
    > => {
      const emp = await minhaEmpresa(context);
      exigeAdmin(emp);
      await exigeAssinatura(context, emp.empresaId);
      const { configEvolution, ErroEvolution, iniciarConexao, urlPublica } = await evolution();
      if (!configEvolution())
        return { ok: false, erro: "O servidor do WhatsApp ainda não está configurado." };
      let numero: string | null = null;
      if (data.numero?.trim()) {
        numero = numeroComDdi(data.numero);
        if (!numero) return { ok: false, erro: "Confira o número: DDD e telefone, só números." };
      }

      const sb = await admin();
      const instancia = instanciaDaEmpresa(emp.empresaId);
      let canal = await canalWhatsApp(emp.empresaId);
      if (!canal) {
        const { error } = await sb.from("atd_canais").insert({
          empresa_id: emp.empresaId,
          tipo: "whatsapp",
          nome: "WhatsApp",
          status: "conectando",
          externo_id: instancia,
        });
        // Dois cliques ao mesmo tempo: o (tipo, externo_id) único deixa só um.
        if (error && error.code !== "23505") throw new Error(error.message);
        canal = await canalWhatsApp(emp.empresaId);
        if (!canal) throw new Error("Não foi possível criar o canal.");
      }
      let { data: segredo } = await sb
        .from("atd_canais_segredos")
        .select("webhook_segredo")
        .eq("canal_id", canal.id)
        .maybeSingle();
      if (!segredo) {
        const r = await sb
          .from("atd_canais_segredos")
          .upsert({ canal_id: canal.id }, { onConflict: "canal_id", ignoreDuplicates: true })
          .select("webhook_segredo");
        segredo = r.data?.[0] ?? null;
        if (!segredo) {
          const again = await sb
            .from("atd_canais_segredos")
            .select("webhook_segredo")
            .eq("canal_id", canal.id)
            .single();
          if (again.error) throw new Error(again.error.message);
          segredo = again.data;
        }
      }

      try {
        const r = await iniciarConexao(
          canal.externo_id ?? instancia,
          {
            url: `${urlPublica()}/api/public/atendimento/whatsapp/${canal.id}`,
            token: segredo.webhook_segredo,
          },
          numero,
        );
        await sb
          .from("atd_canais")
          .update({ status: "conectando", ultimo_status_em: new Date().toISOString() })
          .eq("id", canal.id);
        if (!r.qr && !r.codigo)
          return { ok: false, erro: "O WhatsApp não mandou o QR Code. Tente de novo." };
        return { ok: true, qr: r.qr, codigo: r.codigo };
      } catch (e) {
        if (e instanceof ErroEvolution && e.status === 409) {
          await atualizarStatus(canal.id, canal.externo_id ?? instancia);
          return { ok: false, erro: e.message };
        }
        return { ok: false, erro: mensagemErro(e) };
      }
    },
  );

async function atualizarStatus(canalId: string, instancia: string) {
  const { estadoInstancia, infoInstancia } = await evolution();
  const sb = await admin();
  const estado = await estadoInstancia(instancia);
  const status: StatusCanal =
    estado === "open" ? "conectado" : estado === "connecting" ? "conectando" : "desconectado";
  let numero: string | null | undefined;
  if (estado === "open") numero = (await infoInstancia(instancia).catch(() => null))?.numero;
  await sb
    .from("atd_canais")
    .update({
      status,
      ...(numero ? { identificador: numero } : {}),
      ultimo_status_em: new Date().toISOString(),
    })
    .eq("id", canalId);
  return { status, numero: numero ?? null };
}

/** Consultado pela tela enquanto o QR está aberto (a cada poucos segundos). */
export const atdStatusWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ status: StatusCanal; numero: string | null }> => {
    const emp = await minhaEmpresa(context);
    const canal = await canalWhatsApp(emp.empresaId);
    if (!canal?.externo_id) return { status: "desconectado", numero: null };
    try {
      const r = await atualizarStatus(canal.id, canal.externo_id);
      return { status: r.status, numero: r.numero ?? canal.identificador };
    } catch {
      return { status: canal.status as StatusCanal, numero: canal.identificador };
    }
  });

export const atdDesconectarWhatsApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true } | { ok: false; erro: string }> => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const canal = await canalWhatsApp(emp.empresaId);
    if (!canal) return { ok: true };
    try {
      if (canal.externo_id) await (await evolution()).removerInstancia(canal.externo_id);
    } catch (e) {
      return { ok: false, erro: mensagemErro(e) };
    }
    const sb = await admin();
    await sb
      .from("atd_canais")
      .update({ status: "desconectado", ultimo_status_em: new Date().toISOString() })
      .eq("id", canal.id);
    return { ok: true };
  });
