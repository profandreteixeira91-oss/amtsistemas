// AMT Assist — horário de atendimento da empresa (atd_config.horario e fuso). Grade vazia = sempre aberto.
// Gravado pelo admin da empresa com a RLS dele (política atd_config_admin_edita); a regra fica em horario.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { exigeAdmin, minhaEmpresa } from "./empresa";
import {
  FUSOS_BRASIL,
  FUSO_PADRAO,
  MAX_INTERVALOS_DIA,
  normalizarGrade,
  validarGrade,
  type GradeHorario,
} from "./horario";

const hhmm = z.string().regex(/^\d{1,2}:\d{2}$/);
const gradeSchema = z
  .record(
    z.enum(["0", "1", "2", "3", "4", "5", "6"]),
    z.array(z.object({ inicio: hhmm, fim: hhmm })).max(MAX_INTERVALOS_DIA),
  )
  .transform((g) => g as unknown as GradeHorario);

export type HorarioEmpresa = { horario: GradeHorario; fuso: string; admin: boolean };

export const atdObterHorario = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<HorarioEmpresa> => {
    const emp = await minhaEmpresa(context);
    const { data, error } = await context.supabase
      .from("atd_config")
      .select("horario, fuso")
      .eq("empresa_id", emp.empresaId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const g = gradeSchema.safeParse(data?.horario ?? {});
    return {
      horario: g.success ? normalizarGrade(g.data) : {},
      fuso: data?.fuso ?? FUSO_PADRAO,
      admin: emp.admin,
    };
  });

export const atdSalvarHorario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        horario: gradeSchema,
        fuso: z.enum(FUSOS_BRASIL.map((f) => f.valor) as [string, ...string[]]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const grade = normalizarGrade(data.horario);
    const erros = validarGrade(grade);
    if (erros.length) return { ok: false as const, erro: erros[0] };
    const emp = await minhaEmpresa(context);
    exigeAdmin(emp);
    const { error } = await context.supabase
      .from("atd_config")
      .update({ horario: grade as unknown as NonNullable<Json>, fuso: data.fuso })
      .eq("empresa_id", emp.empresaId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
