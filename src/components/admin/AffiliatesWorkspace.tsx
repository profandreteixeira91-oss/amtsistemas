import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { amtSupabase } from "@/integrations/amt-supabase/client";
import { PartnerMaterialsPanel } from "@/components/admin/PartnerMaterialsPanel";
import {
  AFFILIATE_PROFILE,
  AFFILIATE_STATUS,
  affiliateLink,
  affiliatesCall,
  brl,
  periodLabel,
  recentPeriods,
  statementText,
  waLink,
  type Affiliate,
  type AffiliateDetail,
  type AffiliateSummary,
} from "@/lib/admin/affiliates";

// Parceiros AMT (fase 1) do AMT Dojo Manager: cadastro e aprovação dos parceiros, academias indicadas, extrato do mês
// e registro do Pix manual. A conta da comissão é da Edge Function `amt-partners` (amtdojomanager); esta tela só mostra
// e registra.

const FILTERS = [
  ["pendente", "Pedidos", (s: string) => s === "pendente"],
  ["ativo", "Ativos", (s: string) => s === "ativo"],
  ["pausado", "Pausados", (s: string) => s === "pausado"],
  ["recusado", "Recusados", (s: string) => s === "recusado"],
  ["todos", "Todos", () => true],
] as const;

const SUB_STATUS: Record<string, string> = {
  trialing: "Em teste",
  active: "Assinante",
  authorized: "Assinante",
  pending: "Pagamento pendente",
  past_due: "Em atraso",
  suspended: "Suspensa",
  cancelled: "Cancelada",
  canceled: "Cancelada",
};

type Feedback = { kind: "ok" | "error"; text: string };
type WelcomeResult = { sent: boolean; error?: string };

/** Resultado das boas-vindas no WhatsApp (Edge Function amt-partners, welcome.ts). */
function welcomeFeedback(w: WelcomeResult | null, done: string): Feedback {
  if (!w) return { kind: "ok", text: `${done}.` };
  return w.sent
    ? { kind: "ok", text: `${done}: as boas-vindas com o link saíram no WhatsApp.` }
    : {
        kind: "error",
        text: `${done}, mas as boas-vindas não saíram no WhatsApp (${w.error ?? "erro"}). Use "Reenviar boas-vindas".`,
      };
}

const date = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString("pt-BR") : "—");

async function audit(action: string, id: string, metadata: Record<string, unknown>) {
  const session = await amtSupabase.auth.getSession();
  if (session.data.session) {
    await amtSupabase.from("audit_logs").insert({
      actor_user_id: session.data.session.user.id,
      action,
      resource_type: "dojo_amt_partner",
      resource_id: id,
      metadata: { sistema: "amt-dojo-manager", ...metadata },
    });
  }
}

function StatusBadge({ status }: { status: string }) {
  const meta = AFFILIATE_STATUS[status] ?? AFFILIATE_STATUS.pendente;
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function AffiliatesWorkspace({
  selectedId,
  onSelect,
}: {
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
}) {
  const [items, setItems] = useState<AffiliateSummary[] | null>(null);
  const [period, setPeriod] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("ativo");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<Feedback | null>(null);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<"parceiros" | "material">("parceiros");

  async function load() {
    try {
      const data = await affiliatesCall<{ affiliates: AffiliateSummary[]; period: string }>("list");
      setItems(data.affiliates);
      setPeriod(data.period);
      setMessage("");
      if (data.affiliates.some((a) => a.status === "pendente"))
        setFilter((f) => (f === "ativo" ? "pendente" : f));
    } catch (error) {
      setItems([]);
      setMessage(
        error instanceof Error ? error.message : "Não foi possível carregar os parceiros.",
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const all = items ?? [];
  const test = FILTERS.find((f) => f[0] === filter)?.[2] ?? (() => true);
  const filtered = all.filter((a) => test(a.status));
  const toPay = all.filter((a) => a.due_previous > 0 && !a.previous_paid);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Parceiros AMT</h2>
          <p className="mt-1 text-sm text-slate-500">
            Quem indica o AMT Dojo Manager ganha a comissão combinada (padrão: 25% por 12 meses do
            que a academia pagar). O pagamento é um Pix manual por mês: confira o extrato, pague e
            marque aqui.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setView((v) => (v === "material" ? "parceiros" : "material"))}
            className="gap-2"
          >
            <FileText className="h-4 w-4" />
            {view === "material" ? "Ver parceiros" : "Material de divulgação"}
          </Button>
          <Button variant="outline" onClick={() => void load()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Atualizar
          </Button>
          <Button
            onClick={() => {
              setView("parceiros");
              setCreating(true);
              onSelect(undefined);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" /> Novo parceiro
          </Button>
        </div>
      </div>

      {notice ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${notice.kind === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}
        >
          {notice.text}
        </div>
      ) : null}

      {message ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {message}
        </div>
      ) : null}

      {view === "material" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <PartnerMaterialsPanel />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              ["Parceiros ativos", all.filter((a) => a.status === "ativo").length],
              ["Pedidos pendentes", all.filter((a) => a.status === "pendente").length],
              ["Academias indicadas", all.reduce((s, a) => s + a.referrals, 0)],
              [
                period ? `A pagar de ${periodLabel(period)}` : "A pagar",
                brl(toPay.reduce((s, a) => s + a.due_previous, 0)),
              ],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">
                  {items === null ? "…" : String(value)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar parceiros">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`rounded-full border px-3 py-1.5 text-sm ${filter === key ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                {label}
                {key === "pendente" && all.some((a) => a.status === "pendente")
                  ? ` (${all.filter((a) => a.status === "pendente").length})`
                  : ""}
              </button>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {items === null ? (
                <div className="p-10 text-center text-sm text-slate-500">Carregando parceiros…</div>
              ) : filtered.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">Nenhum parceiro aqui.</div>
              ) : (
                filtered.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setCreating(false);
                      setNotice(null);
                      onSelect(a.id);
                    }}
                    className={`block w-full border-b border-slate-100 px-4 py-3.5 text-left last:border-0 hover:bg-slate-50 ${selectedId === a.id ? "bg-blue-50/60" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-medium text-slate-950">{a.name}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {AFFILIATE_PROFILE[a.profile] ?? a.profile} ·{" "}
                      {[a.city, a.state].filter(Boolean).join("/") || "—"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {a.status === "pendente"
                        ? `Pedido pelo site em ${date(a.created_at)}`
                        : `${a.referrals} academia(s) · ${a.paying} pagando · ${a.code ?? "sem código"}`}
                    </p>
                    {a.due_previous > 0 ? (
                      <p
                        className={`mt-1 text-xs font-semibold ${a.previous_paid ? "text-emerald-700" : "text-amber-700"}`}
                      >
                        {periodLabel(period)}: {brl(a.due_previous)}{" "}
                        {a.previous_paid ? "· pago" : "· a pagar"}
                      </p>
                    ) : null}
                  </button>
                ))
              )}
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              {creating ? (
                <AffiliateForm
                  onSaved={(a, n) => {
                    setNotice(n);
                    setCreating(false);
                    void load();
                    onSelect(a.id);
                  }}
                  onCancel={() => setCreating(false)}
                />
              ) : selectedId ? (
                <AffiliateDetailPanel
                  key={selectedId}
                  id={selectedId}
                  onChanged={() => void load()}
                />
              ) : (
                <div className="flex min-h-64 items-center justify-center text-center text-sm text-slate-500">
                  Selecione um parceiro, ou cadastre um novo.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

type FormState = {
  name: string;
  whatsapp: string;
  email: string;
  city: string;
  state: string;
  profile: string;
  pix_key: string;
  document: string;
  code: string;
  commission_rate: string;
  commission_months: string;
  admin_notes: string;
};

const toForm = (a?: Affiliate): FormState => ({
  name: a?.name ?? "",
  whatsapp: a?.whatsapp ?? "",
  email: a?.email ?? "",
  city: a?.city ?? "",
  state: a?.state ?? "",
  profile: a?.profile ?? "professor",
  pix_key: a?.pix_key ?? "",
  document: a?.document ?? "",
  code: a?.code ?? "",
  commission_rate: String(Math.round((a?.commission_rate ?? 0.25) * 100)),
  commission_months: String(a?.commission_months ?? 12),
  admin_notes: a?.admin_notes ?? "",
});

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-medium text-slate-600">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

function FormFields({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  const bind = (k: keyof FormState) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }),
  });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome (aparece para a academia: “Indicação de …”)">
        <Input {...bind("name")} maxLength={120} />
      </Field>
      <Field label="WhatsApp (com DDD)">
        <Input {...bind("whatsapp")} maxLength={20} inputMode="tel" />
      </Field>
      <Field label="E-mail">
        <Input {...bind("email")} maxLength={160} />
      </Field>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <Field label="Cidade">
          <Input {...bind("city")} maxLength={80} />
        </Field>
        <Field label="UF">
          <Input {...bind("state")} maxLength={2} className="uppercase" />
        </Field>
      </div>
      <Field label="Perfil">
        <select
          {...bind("profile")}
          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
          {Object.entries(AFFILIATE_PROFILE).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Chave Pix">
        <Input {...bind("pix_key")} maxLength={140} />
      </Field>
      <Field label="CPF ou CNPJ (para o recibo)">
        <Input {...bind("document")} maxLength={18} />
      </Field>
      <Field label="Código (vazio = gerar sozinho; 6 a 12 letras e números)">
        <Input
          {...bind("code")}
          maxLength={12}
          className="uppercase"
          placeholder="ex.: SENSEIJOAO"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Comissão (%)">
          <Input {...bind("commission_rate")} inputMode="numeric" maxLength={2} />
        </Field>
        <Field label="Por quantos meses">
          <Input {...bind("commission_months")} inputMode="numeric" maxLength={2} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Anotações da AMT (só aqui)">
          <Textarea {...bind("admin_notes")} rows={2} maxLength={2000} />
        </Field>
      </div>
    </div>
  );
}

const payload = (f: FormState) => ({
  name: f.name,
  whatsapp: f.whatsapp,
  email: f.email,
  city: f.city,
  state: f.state,
  profile: f.profile,
  pix_key: f.pix_key,
  document: f.document,
  ...(f.code.trim() ? { code: f.code } : {}),
  commission_rate: Number(f.commission_rate) / 100,
  commission_months: Number(f.commission_months),
  admin_notes: f.admin_notes,
});

function AffiliateForm({
  onSaved,
  onCancel,
}: {
  onSaved: (a: Affiliate, notice: Feedback) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(toForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      const { affiliate, whatsapp } = await affiliatesCall<{
        affiliate: Affiliate;
        whatsapp: WelcomeResult | null;
      }>("save", payload(form));
      await audit("dojo_amt_partner.created", affiliate.id, {
        name: affiliate.name,
        code: affiliate.code,
      });
      onSaved(affiliate, welcomeFeedback(whatsapp, "Parceiro cadastrado"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4 text-sm">
      <div>
        <h3 className="text-base font-semibold text-slate-950">Novo parceiro</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Entra já ativo e recebe as boas-vindas com o link no WhatsApp, pelo número do suporte.
        </p>
      </div>
      <FormFields form={form} setForm={setForm} />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex gap-2">
        <Button onClick={() => void save()} disabled={busy} className="gap-2">
          <Save className="h-4 w-4" /> Cadastrar
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function AffiliateDetailPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const periods = recentPeriods(12);
  const [period, setPeriod] = useState(periods[0]);
  const [detail, setDetail] = useState<AffiliateDetail | null>(null);
  const [form, setForm] = useState<FormState>(toForm());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function load(p = period) {
    try {
      const data = await affiliatesCall<AffiliateDetail>("get", { id, period: p });
      setDetail(data);
      setForm(toForm(data.affiliate));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível abrir o parceiro.");
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recarrega quando troca o parceiro
  }, [id]);

  async function run(label: string, fn: () => Promise<Feedback | void>, okText: string) {
    setBusy(true);
    setFeedback(null);
    try {
      setFeedback((await fn()) ?? { kind: "ok", text: okText });
    } catch (e) {
      setFeedback({
        kind: "error",
        text: `${label}: ${e instanceof Error ? e.message : "falhou"}`,
      });
    } finally {
      await load();
      onChanged();
      setBusy(false);
    }
  }

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!detail) return <p className="text-sm text-slate-500">Carregando…</p>;
  const a = detail.affiliate;
  const st = detail.statement;
  const paidThis = detail.payouts.find((p) => p.period === st.period);
  const copy = (text: string, ok: string) =>
    void navigator.clipboard.writeText(text).then(() => setFeedback({ kind: "ok", text: ok }));

  const setStatus = (status: string, okText: string) =>
    run(
      "Situação",
      async () => {
        const { whatsapp } = await affiliatesCall<{ whatsapp: WelcomeResult | null }>("save", {
          id,
          status,
        });
        await audit("dojo_amt_partner.status_changed", id, { from: a.status, to: status });
        if (whatsapp) return welcomeFeedback(whatsapp, "Parceiro aprovado");
      },
      okText,
    );

  return (
    <div className="space-y-6 text-sm">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-950">{a.name}</h3>
            <StatusBadge status={a.status} />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {AFFILIATE_PROFILE[a.profile] ?? a.profile} ·{" "}
            {a.source === "site" ? "pediu pelo site" : "cadastrado pela AMT"} em{" "}
            {date(a.created_at)} · comissão de {Math.round(a.commission_rate * 100)}% por{" "}
            {a.commission_months} meses
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {a.status === "pendente" ? (
            <>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void setStatus("ativo", "Parceiro aprovado.")}
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" /> Aprovar
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void setStatus("recusado", "Pedido recusado.")}
              >
                Recusar
              </Button>
            </>
          ) : a.status === "ativo" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void setStatus(
                  "pausado",
                  "Parceiro pausado: o link deixa de ligar academias novas.",
                )
              }
            >
              Pausar
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void setStatus("ativo", "Parceiro ativo de novo.")}
            >
              Reativar
            </Button>
          )}
        </div>
      </header>

      {feedback ? (
        <div
          className={`rounded-lg border px-3 py-2 text-sm ${feedback.kind === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}
        >
          {feedback.text}
        </div>
      ) : null}

      {a.pitch ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
          <p className="text-xs font-semibold text-slate-500">Como pretende indicar</p>
          <p className="mt-1 whitespace-pre-wrap">{a.pitch}</p>
        </div>
      ) : null}

      {a.code ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2">
          <span className="font-mono text-sm font-semibold text-blue-900">
            {affiliateLink(a.code)}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => copy(affiliateLink(a.code!), "Link copiado.")}
          >
            <Copy className="h-3.5 w-3.5" /> Copiar link
          </Button>
          {a.status === "ativo" ? (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={busy}
              onClick={() =>
                void run(
                  "Boas-vindas",
                  async () => {
                    const { whatsapp } = await affiliatesCall<{ whatsapp: WelcomeResult }>(
                      "welcome",
                      { id },
                    );
                    await audit("dojo_amt_partner.welcome_sent", id, { sent: whatsapp.sent });
                    return welcomeFeedback(whatsapp, "Pronto");
                  },
                  "",
                )
              }
            >
              <MessageCircle className="h-3.5 w-3.5" /> Reenviar boas-vindas
            </Button>
          ) : null}
        </div>
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-slate-950">Extrato do mês</h4>
          <select
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              void load(e.target.value);
            }}
            className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {periodLabel(p)}
              </option>
            ))}
          </select>
        </div>
        {st.lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-slate-500">
            Nenhum pagamento com comissão em {periodLabel(st.period)}.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Academia</th>
                  <th className="px-3 py-2">Pago em</th>
                  <th className="px-3 py-2 text-right">Valor pago</th>
                  <th className="px-3 py-2 text-right">Comissão</th>
                </tr>
              </thead>
              <tbody>
                {st.lines.map((l) => (
                  <tr key={`${l.payment_id}-${l.reversal}`} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      {l.academy}
                      {l.reversal ? (
                        <span className="ml-2 text-xs text-red-600">estorno</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{date(l.paid_at)}</td>
                    <td className="px-3 py-2 text-right">{brl(l.base)}</td>
                    <td
                      className={`px-3 py-2 text-right font-medium ${l.commission < 0 ? "text-red-600" : ""}`}
                    >
                      {brl(l.commission)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td className="px-3 py-2" colSpan={3}>
                    Total
                  </td>
                  <td className="px-3 py-2 text-right">{brl(st.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {st.lines.length ? (
            <>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => copy(statementText(a, st), "Extrato copiado.")}
              >
                <Copy className="h-3.5 w-3.5" /> Copiar extrato
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" asChild>
                <a
                  href={waLink(a.whatsapp, statementText(a, st))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Mandar no WhatsApp
                </a>
              </Button>
            </>
          ) : null}
          {paidThis ? (
            <span className="text-sm text-emerald-700">
              Pago em {date(paidThis.paid_at)}: {brl(paidThis.amount)}
              {paidThis.note ? ` (${paidThis.note})` : ""}
            </span>
          ) : st.total > 0 ? (
            <>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anotação do Pix (opcional)"
                maxLength={500}
                className="h-9 w-56"
              />
              <Button
                size="sm"
                disabled={busy}
                className="gap-1.5"
                onClick={() => {
                  if (
                    !window.confirm(
                      `Confirma que pagou ${brl(st.total)} para ${a.name} (${periodLabel(st.period)})${a.pix_key ? ` na chave ${a.pix_key}` : ""}?`,
                    )
                  )
                    return;
                  void run(
                    "Pagamento",
                    async () => {
                      await affiliatesCall("pay", { id, period: st.period, note });
                      await audit("dojo_amt_partner.paid", id, {
                        period: st.period,
                        amount: st.total,
                      });
                      setNote("");
                    },
                    "Pagamento registrado.",
                  );
                }}
              >
                <Wallet className="h-4 w-4" /> Marcar como pago
              </Button>
            </>
          ) : null}
        </div>
      </section>

      <section className="space-y-2">
        <h4 className="font-semibold text-slate-950">
          Academias indicadas ({detail.referrals.length})
        </h4>
        {detail.referrals.length === 0 ? (
          <p className="text-slate-500">Nenhuma academia criou conta pelo link ainda.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Academia</th>
                  <th className="px-3 py-2">Conta criada</th>
                  <th className="px-3 py-2">Situação</th>
                  <th className="px-3 py-2">1º pagamento</th>
                </tr>
              </thead>
              <tbody>
                {detail.referrals.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      {r.academy?.trade_name || "(sem nome)"}
                      <span className="block text-xs text-slate-400">
                        {[r.academy?.city, r.academy?.state].filter(Boolean).join("/")}
                      </span>
                    </td>
                    <td className="px-3 py-2">{date(r.created_at)}</td>
                    <td className="px-3 py-2">
                      {r.status === "cancelado"
                        ? "Indicação cancelada"
                        : (SUB_STATUS[r.subscription?.status ?? ""] ??
                          r.subscription?.status ??
                          "—")}
                      {r.subscription?.plan_code ? (
                        <span className="block text-xs text-slate-400">
                          {r.subscription.plan_code}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{date(r.first_paid_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detail.payouts.length ? (
        <section className="space-y-2">
          <h4 className="font-semibold text-slate-950">Pagamentos feitos</h4>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {detail.payouts.map((p, i) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span>
                  {periodLabel(p.period)}: <strong>{brl(p.amount)}</strong> em {date(p.paid_at)}
                  {p.note ? <span className="text-slate-500"> · {p.note}</span> : null}
                </span>
                {i === 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1.5 text-slate-500"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Desfazer o registro do pagamento de ${periodLabel(p.period)}? (O Pix em si não volta.)`,
                        )
                      )
                        return;
                      void run(
                        "Desfazer",
                        async () => {
                          await affiliatesCall("unpay", { id, period: p.period });
                          await audit("dojo_amt_partner.unpaid", id, {
                            period: p.period,
                            amount: p.amount,
                          });
                        },
                        "Registro desfeito.",
                      );
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Desfazer
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3 border-t border-slate-100 pt-5">
        <h4 className="font-semibold text-slate-950">Dados do parceiro</h4>
        <FormFields form={form} setForm={setForm} />
        <Button
          size="sm"
          disabled={busy}
          className="gap-1.5"
          onClick={() =>
            void run(
              "Salvar",
              async () => {
                await affiliatesCall("save", { id, ...payload(form) });
                await audit("dojo_amt_partner.saved", id, { name: form.name });
              },
              "Dados salvos.",
            )
          }
        >
          <Save className="h-4 w-4" /> Salvar dados
        </Button>
      </section>
    </div>
  );
}
