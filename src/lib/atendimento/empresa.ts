// AMT Assist — empresa do usuário logado, para as funções de servidor (recebe o cliente com a RLS do usuário).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Empresa do AMT Assist do usuário logado e se ele é admin dela. */
export async function minhaEmpresa(ctx: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{ empresaId: string; admin: boolean }> {
  const { data: membros, error } = await ctx.supabase
    .from("membros")
    .select("empresa_id, role")
    .eq("user_id", ctx.userId)
    .eq("ativo", true);
  if (error) throw new Error(error.message);
  const ids = (membros ?? []).map((m) => m.empresa_id);
  if (!ids.length) throw new Error("Cadastre a empresa primeiro.");
  const { data: a, error: errA } = await ctx.supabase
    .from("atd_assinaturas")
    .select("empresa_id")
    .in("empresa_id", ids)
    .limit(1)
    .maybeSingle();
  if (errA) throw new Error(errA.message);
  if (!a) throw new Error("Cadastre a empresa primeiro.");
  const m = membros!.find((x) => x.empresa_id === a.empresa_id)!;
  return { empresaId: a.empresa_id, admin: m.role === "admin" };
}

export function exigeAdmin(e: { admin: boolean }) {
  if (!e.admin) throw new Error("Só o administrador da empresa pode mudar o atendimento.");
}
