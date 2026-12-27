// AMT Atende — fluxos de atendimento da empresa: lista, editor (rascunho), publicação e a chave PIX.
// O rascunho é gravado pelo próprio dono (RLS: só admin da empresa). Publicar passa pelo servidor: confere o fluxo
// inteiro (`conferirRascunho`) e grava `publicado` com a chave admin, porque o banco não deixa o navegador mexer
// na versão publicada (gatilho atd_fluxo_protege_publicado).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { exigeAdmin, minhaEmpresa } from "./empresa";
import { conferirRascunho, fluxoSchema, rascunhoSchema, type Fluxo, type Problema } from "./fluxo";
import type { GradeHorario } from "./horario";
import { fluxoEmBranco } from "./grafo";
import { SEGMENTOS_MODELO, dadosModeloSchema, montarModelo } from "./modelos";
import { TIPOS_CHAVE, validarConfigPix, type ConfigPix } from "./pix";

const MAX_RASCUNHO = 400_000; // caracteres do JSON (300 blocos com folga)

function lerPix(valor: unknown): ConfigPix | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as Partial<ConfigPix>;
  return validarConfigPix(v).length ? null : (v as ConfigPix);
}

export type ResumoFluxo = {
  id: string;
  nome: string;
  ativo: boolean;
  publicadoEm: string | null;
  atualizadoEm: string;
  /** O rascunho tem mudanças que ainda não foram publicadas. */
  pendente: boolean;
};

export const atdListarFluxos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const emp = await minhaEmpresa(context);
    const { data, error } = await context.supabase
      .from("atd_fluxos")
      .select("id, nome, ativo, publicado_em, updated_at, rascunho, publicado")
      .eq("empresa_id", emp.empresaId)
      .order("created_at");
    if (error) throw new Error(error.message);
    const fluxos: ResumoFluxo[] = (data ?? []).map((f) => ({
      id: f.id,
      nome: f.nome,
      ativo: f.ativo,
      publicadoEm: f.publicado_em,
      atualizadoEm: f.updated_at,
      pendente: JSON.stringify(f.rascunho) !== JSON.stringify(f.publicado),
    }));
    return { fluxos, admin: emp.admin };
  });

/** Fluxo novo: em branco ou montado a partir do modelo do tipo de negócio, com os dados que o dono preencheu. */
export const atdCriarFluxo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        nome: z.string().trim().min(1).max(80),
        modelo: z
          .object({ segmento: z.enum(SEGMENTOS_MODELO), dados: dadosModeloSchema })
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const rascunho = data.modelo
      ? montarModelo(data.modelo.segmento, data.modelo.dados)
      : fluxoEmBranco();
    const { data: novo, error } = await context.supabase
      .from("atd_fluxos")
      .insert({
        empresa_id: emp.empresaId,
        nome: data.nome,
        modelo: data.modelo?.segmento ?? null,
        rascunho: rascunho as unknown as NonNullable<Json>,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: novo.id };
  });

export type FluxoEditor = {
  id: string;
  nome: string;
  ativo: boolean;
  publicadoEm: string | null;
  rascunho: Fluxo;
  /** Outros fluxos da empresa, com a versão publicada (o simulador usa no "Ir para outro fluxo"). */
  outros: { id: string; nome: string; ativo: boolean; publicado: Fluxo | null }[];
  pix: ConfigPix | null;
  empresaId: string;
  nomeEmpresa: string;
  horario: GradeHorario | null;
  fuso: string;
  admin: boolean;
};

export const atdObterFluxo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<FluxoEditor> => {
    const emp = await minhaEmpresa(context);
    const [{ data: f, error }, { data: outros }, { data: cfg }, { data: empresa }] =
      await Promise.all([
        context.supabase
          .from("atd_fluxos")
          .select("id, nome, ativo, publicado_em, rascunho")
          .eq("id", data.id)
          .eq("empresa_id", emp.empresaId)
          .maybeSingle(),
        context.supabase
          .from("atd_fluxos")
          .select("id, nome, ativo, publicado")
          .eq("empresa_id", emp.empresaId)
          .neq("id", data.id),
        context.supabase
          .from("atd_config")
          .select("pix, horario, fuso")
          .eq("empresa_id", emp.empresaId)
          .maybeSingle(),
        context.supabase
          .from("empresas")
          .select("nome_fantasia")
          .eq("id", emp.empresaId)
          .maybeSingle(),
      ]);
    if (error) throw new Error(error.message);
    if (!f) throw new Error("Fluxo não encontrado.");
    const r = rascunhoSchema.safeParse(f.rascunho);
    const publicado = (v: unknown): Fluxo | null => {
      const p = fluxoSchema.safeParse(v);
      return p.success ? p.data : null;
    };
    return {
      id: f.id,
      nome: f.nome,
      ativo: f.ativo,
      publicadoEm: f.publicado_em,
      rascunho: (r.success ? r.data : fluxoEmBranco()) as Fluxo,
      outros: (outros ?? []).map((o) => ({
        id: o.id,
        nome: o.nome,
        ativo: o.ativo,
        publicado: publicado(o.publicado),
      })),
      pix: lerPix(cfg?.pix),
      empresaId: emp.empresaId,
      nomeEmpresa: empresa?.nome_fantasia ?? "",
      horario: (cfg?.horario as GradeHorario | null) ?? null,
      fuso: cfg?.fuso ?? "America/Sao_Paulo",
      admin: emp.admin,
    };
  });

export const atdSalvarRascunho = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        nome: z.string().trim().min(1).max(80),
        rascunho: rascunhoSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (JSON.stringify(data.rascunho).length > MAX_RASCUNHO)
      throw new Error("O fluxo ficou grande demais. Divida em dois fluxos.");
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const { error } = await context.supabase
      .from("atd_fluxos")
      .update({ nome: data.nome, rascunho: data.rascunho as unknown as NonNullable<Json> })
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId);
    if (error) throw new Error(error.message);
    return { ok: true as const, salvoEm: new Date().toISOString() };
  });

/** Publica o rascunho: o robô passa a responder com esta versão (e o fluxo fica ativo). */
export const atdPublicarFluxo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; problemas: Problema[] }> => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const [{ data: f, error }, { data: outros }, { data: cfg }] = await Promise.all([
      context.supabase
        .from("atd_fluxos")
        .select("id, rascunho")
        .eq("id", data.id)
        .eq("empresa_id", emp.empresaId)
        .maybeSingle(),
      context.supabase
        .from("atd_fluxos")
        .select("id")
        .eq("empresa_id", emp.empresaId)
        .neq("id", data.id),
      context.supabase
        .from("atd_config")
        .select("pix")
        .eq("empresa_id", emp.empresaId)
        .maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    if (!f) throw new Error("Fluxo não encontrado.");

    const { fluxo, problemas } = conferirRascunho(
      f.rascunho,
      (outros ?? []).map((o) => o.id),
      { pixConfigurado: !!lerPix(cfg?.pix) },
    );
    if (!fluxo || problemas.some((p) => p.nivel === "erro")) return { ok: false, problemas };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: errPub } = await supabaseAdmin
      .from("atd_fluxos")
      .update({
        publicado: fluxo as unknown as Json,
        rascunho: fluxo as unknown as NonNullable<Json>,
        publicado_em: new Date().toISOString(),
        publicado_por: context.userId,
        ativo: true,
      })
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId);
    if (errPub) throw new Error(errPub.message);
    return { ok: true, problemas };
  });

export const atdAtivarFluxo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), ativo: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const { data: f } = await context.supabase
      .from("atd_fluxos")
      .select("publicado_em")
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId)
      .maybeSingle();
    if (!f) throw new Error("Fluxo não encontrado.");
    if (data.ativo && !f.publicado_em) throw new Error("Publique o fluxo antes de ligar.");
    const { error } = await context.supabase
      .from("atd_fluxos")
      .update({ ativo: data.ativo })
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const atdExcluirFluxo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const { error } = await context.supabase
      .from("atd_fluxos")
      .delete()
      .eq("id", data.id)
      .eq("empresa_id", emp.empresaId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

const pixSchema = z.object({
  tipoChave: z.enum(TIPOS_CHAVE),
  chave: z.string().trim().min(3).max(77),
  nome: z.string().trim().min(2).max(60),
  cidade: z.string().trim().min(2).max(60),
});

/** Grava (ou apaga, com `null`) a chave PIX da empresa, usada por todos os blocos PIX. */
export const atdSalvarPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ pix: pixSchema.nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.pix) {
      const erros = validarConfigPix(data.pix);
      if (erros.length) return { ok: false as const, erro: erros[0] };
    }
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const { error } = await context.supabase
      .from("atd_config")
      .update({ pix: data.pix as unknown as Json })
      .eq("empresa_id", emp.empresaId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
