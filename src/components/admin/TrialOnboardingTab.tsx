import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, OctagonX, Play, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inbox } from "@/lib/support-inbox";

// Boas-vindas do teste grátis (função support-inbox, onboarding.ts no repositório amtdojomanager): 5 mensagens
// durante o teste, assinadas pelo professor que criou o Dojo Manager, sobre a implantação assistida e os primeiros
// passos. Aqui o dono liga/desliga, vê quem está em teste, o que já saiu e o que vem, e lê as mensagens.

type Step = { step: number; status: string; sent_at: string; note: string | null };

type Item = {
  owner_id: string;
  academy: string | null;
  first_name: string | null;
  phone: string | null;
  plan_code: string | null;
  status: string;
  signup_at: string;
  trial_ends_at: string | null;
  students: number;
  implementation: { status: string; hold: boolean } | null;
  chat_id: string | null;
  steps: Step[];
  stopped: { reason: string; label: string; at: string | null } | null;
  next: { step: number; day: string | null; waiting: string | null } | null;
};

export type OnboardingOverview = {
  settings: { enabled: boolean };
  business_hours: boolean;
  founder: string;
  steps: { step: number; label: string; when: string }[];
  preview: { step: number; label: string; when: string; variant: string; text: string }[];
  items: Item[];
};

/** Resposta das ações do painel ("Verificar agora" devolve as contagens). */
type ActionResult = { sent?: number; failed?: number; skipped?: string } | null;

const IMPLEMENTATION_LABEL: Record<string, string> = {
  rascunho: "implantação em rascunho",
  enviada: "implantação enviada",
  em_implantacao: "em implantação",
  concluida: "implantação concluída",
};

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const brDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
const brCalendar = (day: string) => day.split("-").reverse().join("/");
const prettyPhone = (d: string | null) => {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d ?? "");
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : d ? `+${d}` : "sem WhatsApp";
};

export function TrialOnboardingTab({
  onOpenChat,
  onData,
}: {
  onOpenChat?: (chatId: string) => void;
  onData?: (d: OnboardingOverview) => void;
}) {
  const [data, setData] = useState<OnboardingOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await inbox<OnboardingOverview>("onboarding_overview");
      setData(d);
      onData?.(d);
    } catch (e) {
      setError(errorText(e, "Não foi possível carregar as boas-vindas."));
    }
  }, [onData]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(
    key: string,
    action: string,
    body: Record<string, unknown>,
    question?: string,
    done?: (r: ActionResult) => string,
  ) {
    if (question && !window.confirm(question)) return;
    setBusy(key);
    setNotice(null);
    try {
      const r = await inbox<ActionResult>(action, body);
      if (done) setNotice(done(r));
      await load();
    } catch (e) {
      window.alert(errorText(e, "Não foi possível concluir."));
    } finally {
      setBusy(null);
    }
  }

  const enabled = data?.settings.enabled ?? false;
  const steps = data?.steps ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Para quem acabou de começar o teste de 14 dias: {steps.length || 5} mensagens assinadas por{" "}
        {data?.founder ?? "o professor fundador"}, sobre a implantação assistida e os primeiros
        passos, pelo número do suporte, de segunda a sábado das 9h às 19h. Para quando o cliente
        assina ou responde SAIR. Se ele responder outra coisa, a conversa fica com a equipe e as
        orientações continuam.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!data || busy !== null}
          onClick={() =>
            void act(
              "toggle",
              "onboarding_settings_save",
              { enabled: !enabled },
              enabled
                ? undefined
                : "Ligar as boas-vindas do teste grátis?\n\nAs mensagens passam a sair sozinhas pelo número do suporte para quem começou o teste nos últimos 2 dias e para os próximos cadastros, em horário comercial.",
            )
          }
          className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium disabled:opacity-60 ${enabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-700"}`}
        >
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${enabled ? "bg-emerald-500" : "bg-slate-300"}`}
          >
            <span
              className={`absolute h-4 w-4 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-4" : "translate-x-0.5"}`}
            />
          </span>
          {enabled ? "Ligado" : "Desligado"}
        </button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          disabled={!enabled || busy !== null}
          title={
            data?.business_hours
              ? "Envia agora o que já está na vez"
              : "Fora do horário comercial: nada é enviado agora"
          }
          onClick={() =>
            void act("run", "onboarding_run", {}, undefined, (r) =>
              r?.skipped
                ? `Nada enviado: ${r.skipped}.`
                : `${r?.sent ?? 0} mensagem(ns) enviada(s)${r?.failed ? `, ${r.failed} falha(s)` : ""}.`,
            )
          }
        >
          {busy === "run" ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Play className="mr-1.5 h-4 w-4" />
          )}
          Verificar agora
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 text-slate-700 hover:bg-slate-100"
          onClick={() => void load()}
          disabled={busy !== null}
        >
          <RefreshCw className="mr-1.5 h-4 w-4" /> Atualizar
        </Button>
      </div>

      {notice ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {!data && !error ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </p>
      ) : null}

      {data ? (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Academias ({data.items.length})
          </h3>
          {data.items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
              Nenhuma academia em teste agora.
            </p>
          ) : (
            data.items.map((it) => (
              <Row
                key={it.owner_id}
                it={it}
                steps={steps}
                busy={busy}
                act={act}
                onOpenChat={onOpenChat}
              />
            ))
          )}
        </section>
      ) : null}

      {data ? (
        <details className="rounded-lg border border-slate-200 bg-white">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700">
            Ver as mensagens
          </summary>
          <div className="space-y-3 border-t border-slate-200 p-3">
            {data.preview.map((p) => (
              <div key={`${p.step}-${p.variant}`}>
                <div className="mb-1 text-xs font-semibold text-slate-500">
                  {p.step}. {p.label} · {p.when.toLowerCase()} · {p.variant}
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-[#e7ffdb] p-3 font-sans text-[13px] leading-snug text-slate-800">
                  {p.text}
                </pre>
              </div>
            ))}
            <p className="text-xs text-slate-500">
              A mensagem certa de cada passo é escolhida na hora do envio, pela situação da academia
              (implantação, alunos cadastrados). Passo que não faz sentido para a academia, ou que
              passou do prazo, é pulado.
            </p>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function Row({
  it,
  steps,
  busy,
  act,
  onOpenChat,
}: {
  it: Item;
  steps: OnboardingOverview["steps"];
  busy: string | null;
  act: (
    key: string,
    action: string,
    body: Record<string, unknown>,
    question?: string,
    done?: (r: ActionResult) => string,
  ) => Promise<void>;
  onOpenChat?: (chatId: string) => void;
}) {
  const name = it.academy || "Academia sem nome";
  let situation: { text: string; tone: string; icon: typeof Clock };
  if (it.status === "active")
    situation = { text: "Assinou", tone: "text-emerald-700", icon: CheckCircle2 };
  else if (it.stopped)
    situation = { text: it.stopped.label, tone: "text-slate-600", icon: OctagonX };
  else if (it.next?.waiting)
    situation = {
      text: `Mensagem ${it.next.step}: ${it.next.waiting.toLowerCase()}`,
      tone: "text-slate-700",
      icon: Clock,
    };
  else if (it.next?.day)
    situation = {
      text: `Mensagem ${it.next.step} em ${brCalendar(it.next.day)}`,
      tone: "text-sky-700",
      icon: Send,
    };
  else situation = { text: "Sequência concluída", tone: "text-slate-600", icon: CheckCircle2 };
  const Icon = situation.icon;
  const implementation = it.implementation
    ? (IMPLEMENTATION_LABEL[it.implementation.status] ?? it.implementation.status)
    : null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">{name}</div>
          <div className="text-xs text-slate-500">
            {it.first_name ? `${it.first_name} · ` : ""}
            {prettyPhone(it.phone)} · cadastro {brDay(it.signup_at)} · teste até{" "}
            {brDay(it.trial_ends_at)}
          </div>
          <div className="text-xs text-slate-500">
            {it.students} aluno(s){implementation ? ` · ${implementation}` : ""}
            {it.implementation?.hold && it.implementation.status !== "concluida"
              ? " (teste guardado)"
              : ""}
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${situation.tone}`}
        >
          <Icon className="h-3.5 w-3.5" /> {situation.text}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {steps.map(({ step, label }) => {
          const s = it.steps.find((x) => x.step === step);
          const cls =
            s?.status === "sent"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : s?.status === "failed"
                ? "border-red-200 bg-red-50 text-red-700"
                : s?.status === "skipped"
                  ? "border-slate-200 bg-slate-100 text-slate-400 line-through"
                  : "border-slate-200 bg-slate-50 text-slate-400";
          const title = !s
            ? `${label}: ainda não enviada`
            : s.status === "sent"
              ? `${label}: enviada em ${brDay(s.sent_at)}`
              : s.status === "failed"
                ? `${label}: falhou, tenta de novo na próxima hora`
                : `${label}: pulada (${s.note || "não se aplica"})`;
          return (
            <span
              key={step}
              title={title}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}
            >
              {step}{" "}
              {s?.status === "sent"
                ? `· ${brDay(s.sent_at).slice(0, 5)}`
                : s?.status === "failed"
                  ? "· falhou"
                  : ""}
            </span>
          );
        })}
        <div className="ml-auto flex flex-wrap gap-1.5">
          {it.chat_id && onOpenChat ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
              onClick={() => onOpenChat(it.chat_id!)}
            >
              Conversa
            </Button>
          ) : null}
          {it.status === "trialing" ? (
            it.stopped ? (
              ["manual", "no_phone"].includes(it.stopped.reason) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
                  disabled={busy !== null}
                  onClick={() =>
                    void act(
                      `res:${it.owner_id}`,
                      "onboarding_resume",
                      { owner_id: it.owner_id },
                      `Retomar as boas-vindas de ${name}?`,
                    )
                  }
                >
                  Retomar
                </Button>
              ) : null
            ) : it.next ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-red-700 hover:bg-red-50"
                disabled={busy !== null}
                onClick={() =>
                  void act(
                    `stop:${it.owner_id}`,
                    "onboarding_stop",
                    { owner_id: it.owner_id },
                    `Parar as boas-vindas de ${name}?`,
                  )
                }
              >
                Parar
              </Button>
            ) : null
          ) : null}
        </div>
      </div>
    </div>
  );
}
