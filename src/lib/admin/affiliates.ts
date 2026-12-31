// Parceiros AMT do AMT Dojo Manager (fase 1, 31/12/2026): Edge Function `amt-partners` no projeto Supabase do Dojo
// (gudjmkiyprgwgxmzbgji; código no repositório amtdojomanager, supabase/functions/amt-partners). O navegador manda o
// token do Control Center; a função confere a sessão e `is_control_center_admin` aqui no amt-sistemas.
// A comissão (25% por 12 meses do que a academia pagar) é calculada lá, em commission.ts; aqui só se mostra.

import { amtSupabase } from "@/integrations/amt-supabase/client";

export const AFFILIATES_URL = "https://gudjmkiyprgwgxmzbgji.supabase.co/functions/v1/amt-partners";
export const DOJO_SITE = "https://amtdojomanager.com.br";

export const AFFILIATE_STATUS: Record<string, { label: string; className: string }> = {
  pendente: { label: "Pedido pendente", className: "border-amber-200 bg-amber-50 text-amber-800" },
  ativo: { label: "Ativo", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  pausado: { label: "Pausado", className: "border-slate-200 bg-slate-50 text-slate-600" },
  recusado: { label: "Recusado", className: "border-red-200 bg-red-50 text-red-700" },
};

export const AFFILIATE_PROFILE: Record<string, string> = {
  professor: "Professor / faixa-preta",
  contador: "Contador",
  federacao: "Federação / liga / evento",
  loja: "Loja de artigos de luta",
  influenciador: "Criador de conteúdo",
  outro: "Outro",
};

export type Affiliate = {
  id: string;
  code: string | null;
  name: string;
  whatsapp: string;
  email: string | null;
  city: string | null;
  state: string | null;
  profile: string;
  pitch: string | null;
  pix_key: string | null;
  document: string | null;
  status: string;
  source: "amt" | "site";
  commission_rate: number;
  commission_months: number;
  admin_notes: string | null;
  created_at: string;
  approved_at: string | null;
  updated_at: string;
};

export type AffiliateSummary = Affiliate & {
  referrals: number;
  paying: number;
  due_previous: number;
  previous_paid: boolean;
  running_current: number;
  paid_total: number;
};

export type StatementLine = {
  payment_id: string;
  owner_id: string;
  base: number;
  commission: number;
  paid_at: string | null;
  reversal: boolean;
  academy: string;
};

export type AffiliatePayout = {
  id: string;
  affiliate_id: string;
  period: string;
  amount: number;
  items: Array<{ payment_id: string; owner_id: string; base: number; commission: number }>;
  note: string | null;
  paid_by: string | null;
  paid_at: string;
};

export type AffiliateDetail = {
  affiliate: Affiliate;
  referrals: Array<{
    id: string;
    owner_id: string;
    status: string;
    created_at: string;
    academy: {
      trade_name: string | null;
      city: string | null;
      state: string | null;
      whatsapp: string | null;
    } | null;
    subscription: {
      status: string;
      plan_code: string;
      billing_period: string | null;
      trial_ends_at: string | null;
    } | null;
    first_paid_at: string | null;
  }>;
  payouts: AffiliatePayout[];
  statement: { period: string; lines: StatementLine[]; total: number };
};

export async function affiliatesCall<T>(
  action: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const { data } = await amtSupabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  let response: Response;
  try {
    response = await fetch(AFFILIATES_URL, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new Error("O servidor do Dojo não respondeu. Verifique a conexão e tente de novo.");
  }
  const result = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? "Não foi possível concluir a operação.");
  return result;
}

export const brl = (v: unknown) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

export const affiliateLink = (code: string) =>
  `${DOJO_SITE}/?indicacao=${encodeURIComponent(code)}`;

export function periodLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Os últimos `count` meses (AAAA-MM), do mais recente para o mais antigo, a partir do mês anterior ao atual. */
export function recentPeriods(count = 12): string[] {
  const out: string[] = [];
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  let y = now.getUTCFullYear();
  let m = now.getUTCMonth(); // mês anterior (0 = dezembro do ano anterior)
  for (let i = 0; i < count; i++) {
    if (m === 0) {
      y -= 1;
      m = 12;
    }
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
  }
  return out;
}

export function waLink(whatsapp: string, text: string): string {
  const digits = whatsapp.replace(/\D/g, "");
  const phone = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Extrato do mês para mandar ao parceiro no WhatsApp (junto com o Pix). */
export function statementText(a: Affiliate, st: AffiliateDetail["statement"]): string {
  const first = a.name.split(" ")[0];
  const lines = st.lines.map((l) => {
    const dia = l.paid_at ? new Date(l.paid_at).toLocaleDateString("pt-BR") : "";
    return l.reversal
      ? `• ${l.academy}: estorno de pagamento já repassado, −${brl(Math.abs(l.commission))}`
      : `• ${l.academy}: pagou ${brl(l.base)}${dia ? ` em ${dia}` : ""} → ${brl(l.commission)}`;
  });
  return [
    `Olá, ${first}! Aqui é da AMT. Segue o seu extrato de Parceiro AMT de ${periodLabel(st.period)}:`,
    "",
    ...lines,
    "",
    `Total da comissão: ${brl(st.total)}`,
    a.pix_key
      ? `O Pix vai para a sua chave ${a.pix_key}.`
      : "Me confirma a sua chave Pix para eu fazer o pagamento?",
    "",
    "Obrigado pela parceria!",
  ].join("\n");
}

/** Mensagem de boas-vindas com o link, para mandar ao aprovar. */
export function welcomeText(a: Affiliate): string {
  const first = a.name.split(" ")[0];
  return [
    `Olá, ${first}! Aqui é da AMT. Seu cadastro no Parceiros AMT foi aprovado.`,
    "",
    `Seu link: ${a.code ? affiliateLink(a.code) : "(sem código)"}`,
    `Seu código: ${a.code ?? "—"}`,
    "",
    `A academia que criar a conta pelo seu link testa 30 dias grátis, com a implantação por nossa conta. Quando ela assinar, você recebe ${Math.round(a.commission_rate * 100)}% de cada mensalidade paga nos primeiros ${a.commission_months} meses, por Pix, todo mês, com o extrato.`,
    "",
    a.pix_key
      ? `Chave Pix cadastrada: ${a.pix_key}`
      : "Me manda a sua chave Pix para os pagamentos?",
  ].join("\n");
}
