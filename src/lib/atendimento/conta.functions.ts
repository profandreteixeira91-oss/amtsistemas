// AMT Assist — conta da empresa: cadastro (teste grátis de 14 dias) e leitura da conta do usuário logado.
// A conta nova só nasce aqui: o servidor valida o CPF/CNPJ e chama `atd_criar_conta` com a chave admin (a função
// SQL não aceita chamada do navegador). Um teste grátis por documento e uma conta de dono por login.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validarDocumento } from "./documento";
import {
  DIAS_TESTE,
  acessoDaAssinatura,
  type Acesso,
  type AssinaturaAtd,
  type StatusAssinatura,
} from "./assinatura";

export const SEGMENTOS = [
  { valor: "pousada", rotulo: "Pousada / hospedagem" },
  { valor: "passeio", rotulo: "Passeio / receptivo" },
  { valor: "restaurante", rotulo: "Restaurante" },
  { valor: "comercio", rotulo: "Comércio e serviços" },
] as const;
export type Segmento = (typeof SEGMENTOS)[number]["valor"];

export const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

const cadastroSchema = z.object({
  nomeFantasia: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  documento: z.string().trim().min(11).max(20),
  telefone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length >= 10 && v.length <= 13, "Informe o WhatsApp com DDD."),
  cidade: z.string().trim().min(2, "Informe a cidade.").max(80),
  estado: z.enum(UFS),
  segmento: z.enum(["pousada", "passeio", "restaurante", "comercio"]),
});
export type CadastroAtd = z.input<typeof cadastroSchema>;

const ERROS_CADASTRO: Record<string, string> = {
  ja_tem_conta: "Este login já tem uma empresa no AMT Assist. Entre com ele para continuar.",
  documento_usado:
    "Este CPF/CNPJ já usou o teste grátis. Se a empresa é sua, entre com o login que fez o cadastro ou fale com a AMT.",
  usuario_invalido: "Sua sessão expirou. Entre de novo.",
};

export const atdCriarConta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => cadastroSchema.parse(d))
  .handler(async ({ data, context }) => {
    const doc = validarDocumento(data.documento);
    if (!doc) return { ok: false as const, erro: "CPF ou CNPJ inválido. Confira os números." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const testeFim = new Date(Date.now() + DIAS_TESTE * 86400_000).toISOString();
    const { data: empresaId, error } = await supabaseAdmin.rpc("atd_criar_conta", {
      p_user: context.userId,
      p_nome_fantasia: data.nomeFantasia,
      p_documento: doc.numero,
      p_documento_tipo: doc.tipo,
      p_telefone: data.telefone,
      p_cidade: data.cidade,
      p_estado: data.estado,
      p_segmento: data.segmento,
      p_teste_fim: testeFim,
    });
    if (error) {
      const chave = Object.keys(ERROS_CADASTRO).find((k) => error.message?.includes(k));
      if (chave) return { ok: false as const, erro: ERROS_CADASTRO[chave] };
      if (error.code === "23505")
        return { ok: false as const, erro: ERROS_CADASTRO.documento_usado };
      console.error("[atendimento] atd_criar_conta", error);
      return {
        ok: false as const,
        erro: "Não consegui criar a conta agora. Tente de novo em instantes.",
      };
    }
    return { ok: true as const, empresaId: empresaId as string };
  });

// Linhas lidas com join/colunas escolhidas, tipadas aqui para o retorno.
type MembroLinha = {
  role: string;
  empresa: {
    id: string;
    nome_fantasia: string;
    cidade: string | null;
    estado: string | null;
  } | null;
};
type AssinaturaLinha = {
  empresa_id: string;
  plano: string;
  status: StatusAssinatura;
  segmento: Segmento | null;
  teste_fim: string;
  periodo_fim: string | null;
  assinada_em: string | null;
};

export type ContaAtd = {
  empresa: { id: string; nome: string; cidade: string | null; estado: string | null };
  papel: "admin" | "equipe";
  plano: string;
  status: StatusAssinatura;
  segmento: Segmento | null;
  testeFim: string;
  periodoFim: string | null;
  acesso: Acesso;
};

/** Conta do AMT Assist do usuário logado (ou `null` se ele ainda não cadastrou a empresa). Lê com a RLS do usuário. */
export const atdMinhaConta = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ContaAtd | null> => {
    const sb = context.supabase;
    const { data: membros, error } = await sb
      .from("membros")
      .select("role, empresa:empresas(id, nome_fantasia, cidade, estado)")
      .eq("user_id", context.userId)
      .eq("ativo", true)
      .returns<MembroLinha[]>();
    if (error) throw new Error(error.message);
    const empresaIds = (membros ?? []).flatMap((m) => (m.empresa ? [m.empresa.id] : []));
    if (!empresaIds.length) return null;

    const { data: assinaturas, error: errA } = await sb
      .from("atd_assinaturas")
      .select("empresa_id, plano, status, segmento, teste_fim, periodo_fim, assinada_em")
      .in("empresa_id", empresaIds)
      .returns<AssinaturaLinha[]>();
    if (errA) throw new Error(errA.message);
    const a = (assinaturas ?? [])[0];
    if (!a) return null;
    const m = (membros ?? []).find((x) => x.empresa?.id === a.empresa_id);
    if (!m?.empresa) return null;

    const assinatura: AssinaturaAtd = {
      status: a.status,
      teste_fim: a.teste_fim,
      periodo_fim: a.periodo_fim,
      assinada_em: a.assinada_em,
    };
    return {
      empresa: {
        id: a.empresa_id,
        nome: m.empresa.nome_fantasia,
        cidade: m.empresa.cidade,
        estado: m.empresa.estado,
      },
      papel: m.role === "admin" ? "admin" : "equipe",
      plano: a.plano,
      status: a.status,
      segmento: a.segmento,
      testeFim: a.teste_fim,
      periodoFim: a.periodo_fim,
      acesso: acessoDaAssinatura(assinatura, new Date()),
    };
  });
