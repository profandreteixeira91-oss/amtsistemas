// AMT Assist — caixa de conversas (/atendimento/conversas). Toda pessoa da empresa (admin ou equipe) lê e atende.
// Leitura com a RLS do usuário; gravação de conversa, contato e mensagem com a chave admin (a RLS não deixa o painel
// gravar), sempre depois de conferir pela RLS que a conversa é da empresa de quem pede. Regras em `conversa.ts`.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { acessoDaAssinatura, type StatusAssinatura } from "./assinatura";
import { assumidaPelaEquipe, devolvidaAoRobo, pausaAte } from "./conversa";
import { minhaEmpresa } from "./empresa";

type Ctx = Parameters<typeof minhaEmpresa>[0];
type Origem = "cliente" | "robo" | "equipe";

export type ItemConversa = {
  id: string;
  status: "robo" | "humano" | "encerrada";
  roboPausadoAte: string | null;
  naoLidas: number;
  ultimaEm: string | null;
  contato: { id: string; nome: string | null; telefone: string | null; etiquetas: string[] };
  ultima: { texto: string | null; tipo: string; origem: Origem; em: string } | null;
};

export type MensagemConversa = {
  id: number;
  direcao: "entrada" | "saida";
  origem: Origem;
  tipo: string;
  texto: string | null;
  midia: { tipo?: string; url?: string; nome?: string } | null;
  em: string;
};

export type ConversaAberta = {
  id: string;
  status: "robo" | "humano" | "encerrada";
  roboPausadoAte: string | null;
  contato: {
    id: string;
    nome: string | null;
    telefone: string | null;
    etiquetas: string[];
    nota: string | null;
  };
  mensagens: MensagemConversa[];
  /** Há mensagens mais antigas que as carregadas. */
  temMais: boolean;
  horasPausa: number;
  /** Responder pelo painel: canal conectado e assinatura liberada. Se não, o motivo. */
  envio: { pode: true } | { pode: false; motivo: string };
};

const id = z.object({ id: z.string().uuid() });
const POR_PAGINA = 80;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function horasDePausa(ctx: Ctx, empresaId: string): Promise<number> {
  const { data } = await ctx.supabase
    .from("atd_config")
    .select("devolver_ao_robo_apos_horas")
    .eq("empresa_id", empresaId)
    .maybeSingle();
  return data?.devolver_ao_robo_apos_horas ?? 12;
}

/** A conversa, lida pela RLS de quem pede: se não volta, não é da empresa dele. */
async function conversaDaEmpresa(ctx: Ctx, conversaId: string) {
  const emp = await minhaEmpresa(ctx);
  const { data, error } = await ctx.supabase
    .from("atd_conversas")
    .select(
      "id, empresa_id, canal_id, status, estado, robo_pausado_ate, contato:atd_contatos(id, externo_id)",
    )
    .eq("id", conversaId)
    .eq("empresa_id", emp.empresaId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Conversa não encontrada.");
  return { emp, conversa: data };
}

export const atdListarConversas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ItemConversa[]> => {
    const emp = await minhaEmpresa(context);
    const { data, error } = await context.supabase
      .from("atd_conversas")
      .select(
        "id, status, robo_pausado_ate, nao_lidas, ultima_mensagem_em, contato:atd_contatos(id, nome, telefone, etiquetas), atd_mensagens(texto, tipo, origem, created_at)",
      )
      .eq("empresa_id", emp.empresaId)
      .not("ultima_mensagem_em", "is", null)
      .order("ultima_mensagem_em", { ascending: false })
      .order("created_at", { referencedTable: "atd_mensagens", ascending: false })
      .limit(1, { referencedTable: "atd_mensagens" })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((c) => {
      if (!c.contato) return [];
      const u = c.atd_mensagens?.[0];
      return [
        {
          id: c.id,
          status: c.status as ItemConversa["status"],
          roboPausadoAte: c.robo_pausado_ate,
          naoLidas: c.nao_lidas,
          ultimaEm: c.ultima_mensagem_em,
          contato: {
            id: c.contato.id,
            nome: c.contato.nome,
            telefone: c.contato.telefone,
            etiquetas: c.contato.etiquetas ?? [],
          },
          ultima: u
            ? { texto: u.texto, tipo: u.tipo, origem: u.origem as Origem, em: u.created_at }
            : null,
        },
      ];
    });
  });

async function situacaoDoEnvio(
  ctx: Ctx,
  empresaId: string,
  canalId: string,
): Promise<ConversaAberta["envio"]> {
  const [{ data: canal }, { data: a }] = await Promise.all([
    ctx.supabase.from("atd_canais").select("status").eq("id", canalId).maybeSingle(),
    ctx.supabase
      .from("atd_assinaturas")
      .select("status, teste_fim, periodo_fim, assinada_em")
      .eq("empresa_id", empresaId)
      .maybeSingle(),
  ]);
  const acesso = acessoDaAssinatura(
    a ? { ...a, status: a.status as StatusAssinatura } : null,
    new Date(),
  );
  if (!acesso.liberado)
    return { pode: false, motivo: acesso.aviso ?? "A assinatura não está ativa." };
  if (canal?.status !== "conectado")
    return { pode: false, motivo: "O WhatsApp está desconectado. Conecte de novo em Canais." };
  return { pode: true };
}

export const atdObterConversa = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), antesDe: z.number().int().positive().optional() }).parse(d),
  )
  .handler(async ({ data, context }): Promise<ConversaAberta> => {
    const emp = await minhaEmpresa(context);
    const { data: c, error } = await context.supabase
      .from("atd_conversas")
      .select(
        "id, canal_id, status, robo_pausado_ate, contato:atd_contatos(id, nome, telefone, etiquetas, nota)",
      )
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!c || !c.contato) throw new Error("Conversa não encontrada.");
    let q = context.supabase
      .from("atd_mensagens")
      .select("id, direcao, origem, tipo, texto, midia, created_at")
      .eq("conversa_id", c.id)
      .order("id", { ascending: false })
      .limit(POR_PAGINA + 1);
    if (data.antesDe) q = q.lt("id", data.antesDe);
    const [{ data: msgs, error: errM }, horasPausa, envio] = await Promise.all([
      q,
      horasDePausa(context, emp.empresaId),
      situacaoDoEnvio(context, emp.empresaId, c.canal_id),
    ]);
    if (errM) throw new Error(errM.message);
    const lista = msgs ?? [];
    return {
      id: c.id,
      status: c.status as ConversaAberta["status"],
      roboPausadoAte: c.robo_pausado_ate,
      contato: { ...c.contato, etiquetas: c.contato.etiquetas ?? [] },
      mensagens: lista
        .slice(0, POR_PAGINA)
        .reverse()
        .map((m) => ({
          id: m.id,
          direcao: m.direcao as MensagemConversa["direcao"],
          origem: m.origem as Origem,
          tipo: m.tipo,
          texto: m.texto,
          midia: (m.midia ?? null) as MensagemConversa["midia"],
          em: m.created_at,
        })),
      temMais: lista.length > POR_PAGINA,
      horasPausa,
      envio,
    };
  });

export const atdMarcarLida = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { conversa } = await conversaDaEmpresa(context, data.id);
    const sb = await admin();
    await sb
      .from("atd_conversas")
      .update({ nao_lidas: 0 })
      .eq("id", conversa.id)
      .gt("nao_lidas", 0);
    return { ok: true as const };
  });

/** A equipe assume: o robô fica quieto nessa conversa pelas horas da configuração. */
export const atdAssumirConversa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { emp, conversa } = await conversaDaEmpresa(context, data.id);
    const agora = new Date();
    const horas = await horasDePausa(context, emp.empresaId);
    const sb = await admin();
    const { error } = await sb
      .from("atd_conversas")
      .update({
        status: "humano",
        estado: assumidaPelaEquipe(conversa.estado, agora) as unknown as NonNullable<Json>,
        robo_pausado_ate: pausaAte(agora, horas),
        atendente_id: context.userId,
      })
      .eq("id", conversa.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Devolve ao robô: a próxima mensagem do cliente começa pelo Início do fluxo. */
export const atdDevolverAoRobo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => id.parse(d))
  .handler(async ({ data, context }) => {
    const { conversa } = await conversaDaEmpresa(context, data.id);
    const sb = await admin();
    const { error } = await sb
      .from("atd_conversas")
      .update({
        status: "encerrada",
        estado: devolvidaAoRobo(conversa.estado, new Date()) as unknown as NonNullable<Json>,
        robo_pausado_ate: null,
        atendente_id: null,
      })
      .eq("id", conversa.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/**
 * Resposta da equipe pelo painel. Grava com o id do WhatsApp (o webhook reconhece e não conta como "equipe no
 * celular" de novo) e assume a conversa, como se tivesse respondido pelo celular.
 */
export const atdEnviarMensagem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), texto: z.string().trim().min(1).max(4000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; erro: string }> => {
    const { emp, conversa } = await conversaDaEmpresa(context, data.id);
    const envio = await situacaoDoEnvio(context, emp.empresaId, conversa.canal_id);
    if (!envio.pode) return { ok: false, erro: envio.motivo };
    if (!conversa.contato?.externo_id) return { ok: false, erro: "Contato sem número." };

    const sb = await admin();
    const { data: canal } = await sb
      .from("atd_canais")
      .select("externo_id")
      .eq("id", conversa.canal_id)
      .maybeSingle();
    if (!canal?.externo_id) return { ok: false, erro: "Canal sem conexão." };

    const { enviar, ErroEvolution } = await import("./evolution.server");
    const { envioDaMensagem } = await import("./whatsapp");
    const e = await envioDaMensagem(
      canal.externo_id,
      conversa.contato.externo_id,
      { tipo: "texto", texto: data.texto },
      async () => "",
      0,
    );
    let externoId: string | null;
    try {
      externoId = await enviar(e.rota, e.corpo);
    } catch (err) {
      const msg =
        err instanceof ErroEvolution
          ? err.status >= 500
            ? err.message
            : `O WhatsApp recusou: ${err.message}`
          : "Não foi possível enviar.";
      return { ok: false, erro: msg };
    }

    const agora = new Date();
    const { error } = await sb.from("atd_mensagens").insert({
      empresa_id: emp.empresaId,
      conversa_id: conversa.id,
      direcao: "saida",
      origem: "equipe",
      tipo: "texto",
      texto: data.texto,
      externo_id: externoId,
      autor_id: context.userId,
    });
    // 23505: o webhook do próprio envio chegou antes e já gravou; a mensagem foi enviada do mesmo jeito.
    if (error && error.code !== "23505")
      console.error("[atendimento] gravar resposta", error.message);
    const horas = await horasDePausa(context, emp.empresaId);
    await sb
      .from("atd_conversas")
      .update({
        status: "humano",
        estado: assumidaPelaEquipe(conversa.estado, agora) as unknown as NonNullable<Json>,
        robo_pausado_ate: pausaAte(agora, horas),
        atendente_id: context.userId,
        nao_lidas: 0,
        ultima_mensagem_em: agora.toISOString(),
      })
      .eq("id", conversa.id);
    return { ok: true };
  });

export const atdSalvarContato = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        conversaId: z.string().uuid(),
        nome: z.string().trim().max(120),
        nota: z.string().max(4000),
        etiquetas: z.array(z.string().trim().min(1).max(40)).max(20),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { conversa } = await conversaDaEmpresa(context, data.conversaId);
    if (!conversa.contato) throw new Error("Contato não encontrado.");
    const sb = await admin();
    const etiquetas = [...new Set(data.etiquetas)];
    const { error } = await sb
      .from("atd_contatos")
      .update({ nome: data.nome || null, nota: data.nota.trim() || null, etiquetas })
      .eq("id", conversa.contato.id);
    if (error) throw new Error(error.message);
    // As etiquetas também vivem no estado do robô (o bloco Condição lê de lá).
    const estado = conversa.estado as { etiquetas?: unknown } | null;
    if (estado && typeof estado === "object" && Array.isArray(estado.etiquetas)) {
      await sb
        .from("atd_conversas")
        .update({ estado: { ...estado, etiquetas } as unknown as NonNullable<Json> })
        .eq("id", conversa.id);
    }
    return { ok: true as const };
  });
