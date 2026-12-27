// AMT Atende — webhook do WhatsApp (Evolution): grava contato, conversa e mensagens e responde pelo motor.
// Só no servidor, com a chave admin (as tabelas de conversa não aceitam gravação do navegador). Regras de quando
// responder em `conversa.ts`; do fluxo em `motor.ts`; do que sai para o cliente em `saida.ts`; do formato da
// Evolution em `whatsapp.ts`.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { acessoDaAssinatura, type StatusAssinatura } from "./assinatura";
import { assumidaPelaEquipe, decidir, pausaAte } from "./conversa";
import { fluxoSchema } from "./fluxo";
import { FUSO_PADRAO, type GradeHorario } from "./horario";
import { proximoPasso, type Estado, type FluxoPublicado } from "./motor";
import { validarConfigPix, type ConfigPix } from "./pix";
import { qrPngBase64 } from "./qr-png";
import { paraCanal } from "./saida";
import { enviar, ErroEvolution } from "./evolution.server";
import {
  envioDaMensagem,
  lerWebhook,
  type ConexaoAtualizada,
  type MensagemRecebida,
} from "./whatsapp";

type Sb = SupabaseClient<Database>;
type Canal = {
  id: string;
  empresa_id: string;
  externo_id: string | null;
  identificador: string | null;
};

/** Comparação que não vaza, pelo tempo, quantos caracteres do segredo acertou. */
function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function processarWebhookWhatsApp(
  canalId: string,
  token: string | null,
  payload: unknown,
): Promise<{ status: number; corpo: Record<string, unknown> }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin as Sb;
  const { data: canal } = await sb
    .from("atd_canais")
    .select("id, empresa_id, externo_id, identificador")
    .eq("id", canalId)
    .eq("tipo", "whatsapp")
    .maybeSingle();
  const { data: segredo } = canal
    ? await sb
        .from("atd_canais_segredos")
        .select("webhook_segredo")
        .eq("canal_id", canal.id)
        .maybeSingle()
    : { data: null };
  if (!canal || !segredo || !token || !iguais(token, segredo.webhook_segredo)) {
    return { status: 401, corpo: { ok: false } };
  }

  let mensagens = 0;
  for (const item of lerWebhook(payload)) {
    if (item.instancia !== canal.externo_id) continue; // evento de outra instância nunca mexe neste canal
    try {
      if (item.evento === "conexao") await atualizarConexao(sb, canal, item);
      else {
        await tratarMensagem(sb, canal, item);
        mensagens++;
      }
    } catch (e) {
      console.error("[atendimento] webhook whatsapp", canal.id, e instanceof Error ? e.message : e);
    }
  }
  return { status: 200, corpo: { ok: true, mensagens } };
}

async function atualizarConexao(sb: Sb, canal: Canal, c: ConexaoAtualizada) {
  const status =
    c.estado === "open" ? "conectado" : c.estado === "connecting" ? "conectando" : "desconectado";
  await sb
    .from("atd_canais")
    .update({
      status,
      identificador: c.estado === "open" ? (c.numero ?? canal.identificador) : canal.identificador,
      ultimo_status_em: new Date().toISOString(),
    })
    .eq("id", canal.id);
}

async function contatoEConversa(sb: Sb, canal: Canal, m: MensagemRecebida) {
  let novo = false;
  let { data: contato } = await sb
    .from("atd_contatos")
    .select("id, nome, telefone, etiquetas, nota")
    .eq("canal_id", canal.id)
    .eq("externo_id", m.jid)
    .maybeSingle();
  if (!contato) {
    const { data, error } = await sb
      .from("atd_contatos")
      .insert({
        empresa_id: canal.empresa_id,
        canal_id: canal.id,
        externo_id: m.jid,
        nome: m.nome,
        telefone: m.telefone,
      })
      .select("id, nome, telefone, etiquetas, nota")
      .single();
    if (error) {
      // Duas mensagens ao mesmo tempo do mesmo contato: a outra já criou.
      const again = await sb
        .from("atd_contatos")
        .select("id, nome, telefone, etiquetas, nota")
        .eq("canal_id", canal.id)
        .eq("externo_id", m.jid)
        .single();
      if (again.error) throw new Error(again.error.message);
      contato = again.data;
    } else {
      contato = data;
      novo = !m.deMim;
    }
  } else if ((m.nome && !contato.nome) || (m.telefone && !contato.telefone)) {
    await sb
      .from("atd_contatos")
      .update({ nome: contato.nome ?? m.nome, telefone: contato.telefone ?? m.telefone })
      .eq("id", contato.id);
  }

  let { data: conversa } = await sb
    .from("atd_conversas")
    .select("id, estado, status, robo_pausado_ate, nao_lidas, updated_at")
    .eq("contato_id", contato.id)
    .maybeSingle();
  if (!conversa) {
    const { data, error } = await sb
      .from("atd_conversas")
      .insert({
        empresa_id: canal.empresa_id,
        canal_id: canal.id,
        contato_id: contato.id,
        status: "encerrada",
      })
      .select("id, estado, status, robo_pausado_ate, nao_lidas, updated_at")
      .single();
    if (error) {
      const again = await sb
        .from("atd_conversas")
        .select("id, estado, status, robo_pausado_ate, nao_lidas, updated_at")
        .eq("contato_id", contato.id)
        .single();
      if (again.error) throw new Error(again.error.message);
      conversa = again.data;
    } else conversa = data;
  }
  return { contato, conversa, novo };
}

async function gravarMensagem(
  sb: Sb,
  empresaId: string,
  conversaId: string,
  m: {
    externoId: string | null;
    direcao: "entrada" | "saida";
    origem: "cliente" | "robo" | "equipe";
    tipo: string;
    texto: string | null;
    midia?: Json;
  },
): Promise<boolean> {
  const linha = {
    empresa_id: empresaId,
    conversa_id: conversaId,
    direcao: m.direcao,
    origem: m.origem,
    tipo: m.tipo,
    texto: m.texto,
    midia: m.midia ?? null,
    externo_id: m.externoId,
  };
  if (!m.externoId) {
    const { error } = await sb.from("atd_mensagens").insert(linha);
    if (error) throw new Error(error.message);
    return true;
  }
  const { data, error } = await sb
    .from("atd_mensagens")
    .upsert(linha, { onConflict: "conversa_id,externo_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

async function tratarMensagem(sb: Sb, canal: Canal, m: MensagemRecebida) {
  const agora = new Date();
  const { contato, conversa, novo } = await contatoEConversa(sb, canal, m);

  if (m.deMim) {
    // Saiu do número da empresa. Se foi o robô, o envio já gravou a mensagem com este id; espera um pouco para
    // não confundir. Se não foi, é a equipe respondendo pelo celular: a conversa passa para ela.
    await espera(2500);
    const { data: doRobo } = await sb
      .from("atd_mensagens")
      .select("id")
      .eq("conversa_id", conversa.id)
      .eq("externo_id", m.id)
      .maybeSingle();
    if (doRobo) return;
    const gravou = await gravarMensagem(sb, canal.empresa_id, conversa.id, {
      externoId: m.id,
      direcao: "saida",
      origem: "equipe",
      tipo: m.tipo,
      texto: m.texto || null,
    });
    if (!gravou) return;
    const horas = await horasDePausa(sb, canal.empresa_id);
    await sb
      .from("atd_conversas")
      .update({
        status: "humano",
        estado: assumidaPelaEquipe(conversa.estado, agora) as unknown as NonNullable<Json>,
        robo_pausado_ate: pausaAte(agora, horas),
        ultima_mensagem_em: agora.toISOString(),
      })
      .eq("id", conversa.id);
    return;
  }

  const gravou = await gravarMensagem(sb, canal.empresa_id, conversa.id, {
    externoId: m.id,
    direcao: "entrada",
    origem: "cliente",
    tipo: m.tipo,
    texto: m.texto || null,
  });
  if (!gravou) return; // o webhook repetiu o mesmo evento

  await sb
    .from("atd_conversas")
    .update({
      ultima_mensagem_em: m.recebidaEm.toISOString(),
      nao_lidas: (conversa.nao_lidas ?? 0) + 1,
    })
    .eq("id", conversa.id);

  const contexto = await contextoDaEmpresa(sb, canal.empresa_id);
  // Até 3 tentativas: se outra mensagem do mesmo cliente mudou a conversa no meio, recalcula com o estado novo.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: atual } = await sb
      .from("atd_conversas")
      .select("estado, status, robo_pausado_ate, updated_at")
      .eq("id", conversa.id)
      .single();
    if (!atual) return;
    const d = decidir(
      {
        estado: atual.estado,
        status: atual.status as "robo" | "humano" | "encerrada",
        roboPausadoAte: atual.robo_pausado_ate,
      },
      { recebidaEm: m.recebidaEm },
      agora,
      contexto.liberado,
    );
    if (!d.responder) return;

    const r = proximoPasso(
      d.estado,
      { texto: m.texto, recebidaEm: m.recebidaEm, primeiraDoContato: novo },
      { ...contexto.motor, nomeContato: contato.nome ?? m.nome ?? undefined },
    );
    const status = r.estado.status;
    const { data: salvo } = await sb
      .from("atd_conversas")
      .update({
        estado: r.estado as unknown as NonNullable<Json>,
        status,
        robo_pausado_ate: status === "humano" ? pausaAte(agora, contexto.horasPausa) : null,
      })
      .eq("id", conversa.id)
      .eq("updated_at", atual.updated_at)
      .select("id");
    if (!salvo?.length) continue;

    await aplicarEtiquetas(sb, contato, r.estado, r.acoes);
    await responder(sb, canal, conversa.id, m.jid, r.acoes);
    return;
  }
  console.error("[atendimento] conversa mudando sem parar", conversa.id);
}

async function horasDePausa(sb: Sb, empresaId: string): Promise<number> {
  const { data } = await sb
    .from("atd_config")
    .select("devolver_ao_robo_apos_horas")
    .eq("empresa_id", empresaId)
    .maybeSingle();
  return data?.devolver_ao_robo_apos_horas ?? 12;
}

async function contextoDaEmpresa(sb: Sb, empresaId: string) {
  const [{ data: assinatura }, { data: cfg }, { data: fluxos }, { data: empresa }] =
    await Promise.all([
      sb
        .from("atd_assinaturas")
        .select("status, teste_fim, periodo_fim, assinada_em")
        .eq("empresa_id", empresaId)
        .maybeSingle(),
      sb
        .from("atd_config")
        .select("horario, fuso, pix, reiniciar_apos_horas, devolver_ao_robo_apos_horas")
        .eq("empresa_id", empresaId)
        .maybeSingle(),
      sb
        .from("atd_fluxos")
        .select("id, nome, ativo, publicado")
        .eq("empresa_id", empresaId)
        .eq("ativo", true),
      sb.from("empresas").select("nome_fantasia").eq("id", empresaId).maybeSingle(),
    ]);
  const acesso = acessoDaAssinatura(
    assinatura
      ? {
          status: assinatura.status as StatusAssinatura,
          teste_fim: assinatura.teste_fim,
          periodo_fim: assinatura.periodo_fim,
          assinada_em: assinatura.assinada_em,
        }
      : null,
    new Date(),
  );
  const publicados: FluxoPublicado[] = [];
  for (const f of fluxos ?? []) {
    const p = fluxoSchema.safeParse(f.publicado);
    if (p.success) publicados.push({ id: f.id, nome: f.nome, ativo: f.ativo, fluxo: p.data });
  }
  const pix =
    cfg?.pix && !validarConfigPix(cfg.pix as Partial<ConfigPix>).length
      ? (cfg.pix as ConfigPix)
      : null;
  return {
    liberado: acesso.liberado,
    horasPausa: cfg?.devolver_ao_robo_apos_horas ?? 12,
    motor: {
      fluxos: publicados,
      nomeEmpresa: empresa?.nome_fantasia ?? "",
      horario: (cfg?.horario as GradeHorario | null) ?? null,
      fuso: cfg?.fuso ?? FUSO_PADRAO,
      pix,
      reiniciarAposHoras: cfg?.reiniciar_apos_horas ?? 12,
    },
  };
}

/** Etiquetas do motor vão para o contato; a anotação vai para a nota do contato, com a data. */
async function aplicarEtiquetas(
  sb: Sb,
  contato: { id: string; nota: string | null },
  estado: Estado,
  acoes: ReturnType<typeof proximoPasso>["acoes"],
) {
  const notas = acoes.flatMap((a) => (a.tipo === "etiquetas" && a.nota ? [a.nota] : []));
  const houveEtiqueta = acoes.some((a) => a.tipo === "etiquetas");
  if (!houveEtiqueta) return;
  const data = new Date().toLocaleString("pt-BR", {
    timeZone: FUSO_PADRAO,
    dateStyle: "short",
    timeStyle: "short",
  });
  const nota = notas.length
    ? [contato.nota, ...notas.map((n) => `${data}: ${n}`)].filter(Boolean).join("\n").slice(-4000)
    : contato.nota;
  await sb.from("atd_contatos").update({ etiquetas: estado.etiquetas, nota }).eq("id", contato.id);
}

async function responder(
  sb: Sb,
  canal: Canal,
  conversaId: string,
  destino: string,
  acoes: ReturnType<typeof proximoPasso>["acoes"],
) {
  if (!canal.externo_id) return;
  for (const item of paraCanal(acoes)) {
    if (item.para !== "cliente") continue;
    const envio = await envioDaMensagem(canal.externo_id, destino, item.mensagem, qrPngBase64);
    let externoId: string | null = null;
    try {
      externoId = await enviar(envio.rota, envio.corpo);
    } catch (e) {
      console.error(
        "[atendimento] envio",
        conversaId,
        e instanceof ErroEvolution ? `${e.status} ${e.message}` : e,
      );
      if (e instanceof ErroEvolution && e.status >= 500) break; // servidor fora: não insiste no resto
      continue;
    }
    await gravarMensagem(sb, canal.empresa_id, conversaId, {
      externoId,
      direcao: "saida",
      origem: "robo",
      tipo:
        envio.tipo === "texto" &&
        item.mensagem.tipo === "texto" &&
        /\n1\. /.test(item.mensagem.texto)
          ? "menu"
          : envio.tipo,
      texto: envio.texto,
      midia: item.mensagem.tipo === "midia" ? (item.mensagem.midia as unknown as Json) : undefined,
    }).catch((e) =>
      console.error("[atendimento] gravar envio", e instanceof Error ? e.message : e),
    );
  }
  await sb
    .from("atd_conversas")
    .update({ ultima_mensagem_em: new Date().toISOString() })
    .eq("id", conversaId);
}
