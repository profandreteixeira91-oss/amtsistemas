import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, MessageSquareWarning, OctagonX, Play, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inbox } from "@/lib/support-inbox";

// Leads do Dojo Manager (função support-inbox, leads.ts no repositório amtdojomanager): quem recebeu o link do teste
// grátis no WhatsApp do suporte e ainda não criou a conta. 4 mensagens: a 1ª no dia seguinte ao link e as outras a
// cada 2 dias (nunca mais de uma mensagem no mesmo dia; equipe que assume a conversa para tudo), assinadas pelo Sensei André; a cada passada o telefone é cruzado com o cadastro do Dojo Manager. Aqui o
// dono liga/desliga, vê quem está na sequência, quem criou a conta e quem escreveu e espera resposta.

type Step = { step: number; status: string; sent_at: string };

type Item = {
  chat_id: string;
  name: string | null;
  phone: string | null;
  origin: string | null;
  origin_label: string | null;
  ad_title: string | null;
  link_at: string;
  last_inbound_at: string | null;
  signup_started: boolean;
  steps: Step[];
  stopped: { reason: string; label: string; at: string | null } | null;
  next: { step: number; at: string | null; waiting: string | null } | null;
};

export type LeadsOverview = {
  settings: { enabled: boolean };
  lead_hours: boolean;
  signature: string;
  steps: { step: number; label: string; when: string }[];
  preview: { step: number; label: string; when: string; variant: string; text: string }[];
  items: Item[];
  summary: { total: number; signed_up: number; waiting_team: number };
  by_origin?: { origin: string; label: string; leads: number; signed_up: number }[];
};

type ActionResult = { sent?: number; failed?: number; converted?: number; skipped?: string } | null;

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const brTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const prettyPhone = (d: string | null) => {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d ?? "");
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : d ? `+${d}` : "sem número";
};

export function TrialLeadsTab({
  onOpenChat,
  onData,
}: {
  onOpenChat?: (chatId: string) => void;
  onData?: (d: LeadsOverview) => void;
}) {
  const [data, setData] = useState<LeadsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await inbox<LeadsOverview>("leads_overview");
      setData(d);
      onData?.(d);
    } catch (e) {
      setError(errorText(e, "Não foi possível carregar os leads."));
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
        Para quem recebeu o link do teste grátis do Dojo Manager aqui no WhatsApp (pelo Assistente
        Virtual ou pela equipe) e ainda não criou a conta: {steps.length || 4} mensagens assinadas por{" "}
        {data?.signature ?? "Sensei André, equipe AMT"}: a primeira no dia seguinte ao link, a partir das 9h, e
        as outras a cada 2 dias, das 8h às 21h. Nunca mais de uma mensagem no mesmo dia: se o celular já
        recebeu outra mensagem nossa no dia, a sequência espera o dia seguinte. Quando você ou a equipe
        escreve na conversa, o assistente e as sequências param na hora. A cada 10 min o telefone é cruzado com o cadastro do Dojo
        Manager: criou a conta, a sequência para e você recebe um alerta. Se o cliente escrever, a
        sequência espera a equipe responder.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!data || busy !== null}
          onClick={() =>
            void act(
              "toggle",
              "leads_settings_save",
              { enabled: !enabled },
              enabled
                ? undefined
                : "Ligar o follow-up dos leads do Dojo Manager?\n\nAs mensagens passam a sair sozinhas pelo número do suporte (a primeira no dia seguinte ao link e as outras a cada 2 dias), para quem recebeu o link do teste nos últimos 2 dias e ainda não criou a conta.",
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
            data?.lead_hours
              ? "Cruza com o cadastro e envia agora o que já está na vez"
              : "Fora do horário (8h às 21h): só cruza com o cadastro"
          }
          onClick={() =>
            void act("run", "leads_run", {}, undefined, (r) =>
              [
                r?.converted ? `${r.converted} lead(s) criaram a conta` : null,
                r?.skipped
                  ? `nada enviado: ${r.skipped}`
                  : `${r?.sent ?? 0} mensagem(ns) enviada(s)${r?.failed ? `, ${r.failed} falha(s)` : ""}`,
              ]
                .filter(Boolean)
                .join(" · ") + ".",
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

      {data ? (
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Leads (7 dias)" value={data.summary.total} />
          <Stat label="Criaram a conta" value={data.summary.signed_up} tone="text-emerald-700" />
          <Stat label="Esperando a equipe" value={data.summary.waiting_team} tone="text-amber-700" />
        </div>
      ) : null}

      {data?.by_origin?.length ? (
        <section className="rounded-lg border border-slate-200 bg-white">
          <h3 className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Por origem (7 dias)
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-slate-500">
                <th className="px-3 py-1.5 font-medium">Origem</th>
                <th className="px-3 py-1.5 text-right font-medium">Leads</th>
                <th className="px-3 py-1.5 text-right font-medium">Criaram a conta</th>
                <th className="px-3 py-1.5 text-right font-medium">Conversão</th>
              </tr>
            </thead>
            <tbody>
              {data.by_origin.map((o) => (
                <tr key={o.origin} className="border-t border-slate-100">
                  <td className="px-3 py-1.5 text-slate-800">{o.label}</td>
                  <td className="px-3 py-1.5 text-right text-slate-800">{o.leads}</td>
                  <td className="px-3 py-1.5 text-right text-emerald-700">{o.signed_up}</td>
                  <td className="px-3 py-1.5 text-right text-slate-600">
                    {o.leads ? `${Math.round((o.signed_up / o.leads) * 100)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500">
            A origem vem da 1ª mensagem: anúncio de clique para WhatsApp (o WhatsApp manda os dados do anúncio),
            chat do site ou a frase do link (“Vim pelo Instagram…”). Dá para trocar à mão na conversa.
          </p>
        </section>
      ) : null}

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
            Conversas com o link do teste ({data.items.length})
          </h3>
          {data.items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
              Nenhum link do teste enviado nos últimos 7 dias.
            </p>
          ) : (
            data.items.map((it) => (
              <Row
                key={it.chat_id}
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
              O intervalo conta da última mensagem da conversa: se o cliente escreveu, a próxima
              mensagem espera mais 2 dias. Se a equipe escreveu, a sequência para. A mensagem 1 muda quando o cliente pediu o
              código do cadastro e não confirmou.
            </p>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone = "text-slate-900" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2 py-2">
      <div className={`text-lg font-semibold ${tone}`}>{value}</div>
      <div className="text-[11px] text-slate-500">{label}</div>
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
  steps: LeadsOverview["steps"];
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
  const name = it.name || prettyPhone(it.phone);
  let situation: { text: string; tone: string; icon: typeof Clock };
  if (it.stopped?.reason === "signed_up")
    situation = { text: it.stopped.label, tone: "text-emerald-700", icon: CheckCircle2 };
  else if (it.stopped)
    situation = { text: it.stopped.label, tone: "text-slate-600", icon: OctagonX };
  else if (it.next?.waiting)
    situation = { text: it.next.waiting, tone: "text-amber-700", icon: MessageSquareWarning };
  else if (it.next?.at)
    situation = {
      text: `Mensagem ${it.next.step} em ${brTime(it.next.at)}`,
      tone: "text-sky-700",
      icon: Send,
    };
  else situation = { text: "Sequência concluída", tone: "text-slate-600", icon: CheckCircle2 };
  const Icon = situation.icon;
  const canResume = it.stopped && ["manual", "send_failed"].includes(it.stopped.reason);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">{name}</div>
          <div className="text-xs text-slate-500">
            {it.origin_label ? (
              <span className="mr-1 rounded bg-fuchsia-50 px-1.5 text-[10px] font-medium text-fuchsia-800" title={it.ad_title ?? undefined}>
                {it.origin_label}
              </span>
            ) : null}
            {prettyPhone(it.phone)} · link em {brTime(it.link_at)}
            {it.last_inbound_at ? ` · última msg do cliente ${brTime(it.last_inbound_at)}` : ""}
          </div>
          {it.signup_started && !it.stopped ? (
            <div className="text-xs font-medium text-amber-700">
              Pediu o código do cadastro e não confirmou
            </div>
          ) : null}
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
                : "border-slate-200 bg-slate-50 text-slate-400";
          const title = !s
            ? `${label}: ainda não enviada`
            : s.status === "sent"
              ? `${label}: enviada em ${brTime(s.sent_at)}`
              : `${label}: falhou, tenta de novo em 10 minutos`;
          return (
            <span
              key={step}
              title={title}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}
            >
              {step}
              {s?.status === "sent" ? ` · ${brTime(s.sent_at).slice(-5)}` : s?.status === "failed" ? " · falhou" : ""}
            </span>
          );
        })}
        <div className="ml-auto flex flex-wrap gap-1.5">
          {onOpenChat ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
              onClick={() => onOpenChat(it.chat_id)}
            >
              Conversa
            </Button>
          ) : null}
          {canResume ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
              disabled={busy !== null}
              onClick={() =>
                void act(
                  `res:${it.chat_id}`,
                  "leads_resume",
                  { chat_id: it.chat_id },
                  `Retomar as mensagens para ${name}?`,
                )
              }
            >
              Retomar
            </Button>
          ) : !it.stopped && it.next ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-red-700 hover:bg-red-50"
              disabled={busy !== null}
              onClick={() =>
                void act(
                  `stop:${it.chat_id}`,
                  "leads_stop",
                  { chat_id: it.chat_id },
                  `Parar as mensagens para ${name}?`,
                )
              }
            >
              Parar
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
