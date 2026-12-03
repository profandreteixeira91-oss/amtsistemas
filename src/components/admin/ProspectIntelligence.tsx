import { useCallback, useEffect, useState } from "react";
import {
  Ban, Check, CircleHelp, Copy, History, Loader2, Mail, MessageCircle, PhoneCall, RefreshCw, Sparkles, ThumbsDown, ThumbsUp, Reply,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  OPPORTUNITY, STAGE_LABEL, loadInteractions, prettyPhone, prospecting,
  type Dispatch, type Interaction, type Prospect, type ProspectMessages,
} from "@/lib/admin/prospecting";

// Mensagens de prospecção de uma empresa: análise comercial da IA (fatos verificados × hipóteses, oportunidades e
// serviço recomendado), mensagens editáveis (e-mail, WhatsApp, follow-ups), ações rápidas e histórico.

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const brDateTime = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const fieldClass = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-500";
const emptyMessages: ProspectMessages = { email_assunto: "", email_corpo: "", whatsapp: "", followup_48h: "", followup_5d: "" };

const INTERACTION_LABEL: Record<Interaction["tipo"], string> = {
  analise: "Análise da IA", mensagens_editadas: "Mensagens editadas", envio: "Envio automático", contato_manual: "Contato feito",
  resposta: "Resposta recebida", interessado: "Interessado", sem_interesse: "Sem interesse", optout: "Não quer contato", nota: "Anotação",
};
const CHANNEL_LABEL: Record<string, string> = { whatsapp: "WhatsApp", email: "e-mail", telefone: "telefone", presencial: "presencial", outro: "outro canal" };

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); window.setTimeout(() => setDone(false), 1500); })}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
    >
      {done ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {done ? "Copiado" : label}
    </button>
  );
}

export function ProspectIntelligenceSheet({
  prospect: p, dispatches, open, onOpenChange, onChanged, onMessage, iaReady,
}: {
  prospect: Prospect;
  dispatches: Dispatch[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onChanged: () => Promise<void>;
  onMessage: (m: string) => void;
  iaReady: boolean;
}) {
  const [messages, setMessages] = useState<ProspectMessages>(p.mensagens ?? emptyMessages);
  const [history, setHistory] = useState<Interaction[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [channel, setChannel] = useState("whatsapp");
  const [note, setNote] = useState("");
  const dirty = JSON.stringify(messages) !== JSON.stringify(p.mensagens ?? emptyMessages);
  const a = p.analise;

  useEffect(() => setMessages(p.mensagens ?? emptyMessages), [p.mensagens]);

  const reloadHistory = useCallback(async () => {
    setHistory(await loadInteractions(p.id).catch(() => []));
  }, [p.id]);
  useEffect(() => {
    if (open) void reloadHistory();
  }, [open, reloadHistory]);

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    setError("");
    try {
      await fn();
      if (ok) onMessage(ok);
      await Promise.all([onChanged(), reloadHistory()]);
    } catch (e) {
      setError(errorText(e, "Não foi possível concluir."));
    } finally {
      setBusy(null);
    }
  }

  function generate() {
    if (p.mensagens && (dirty || p.mensagens_editadas_em) && !window.confirm("Gerar de novo substitui a análise e as mensagens atuais, inclusive o que você editou. Continuar?")) return;
    void run("gerar", () => prospecting.analyze(p.id), `Mensagens geradas para ${p.nome}.`);
  }

  function registerAction(tipo: "contato_manual" | "resposta" | "interessado" | "sem_interesse" | "optout" | "nota", ok: string) {
    if (tipo === "optout" && !window.confirm("Registrar que a empresa pediu para não receber contatos? Ela entra na lista de supressão e nada mais é enviado.")) return;
    if (tipo === "nota" && !note.trim()) {
      setError("Escreva a anotação no campo acima.");
      return;
    }
    void run(tipo, async () => {
      await prospecting.register(p.id, tipo, channel, note.trim());
      setNote("");
    }, ok);
  }

  const waLink = p.whatsapp && messages.whatsapp ? `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(messages.whatsapp)}` : null;
  const mailLink = p.email && messages.email_corpo ? `mailto:${p.email}?subject=${encodeURIComponent(messages.email_assunto)}&body=${encodeURIComponent(messages.email_corpo)}` : null;
  const set = (key: keyof ProspectMessages, value: string) => setMessages((m) => ({ ...m, [key]: value }));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            Mensagens de prospecção · {p.nome}
            {p.oportunidade ? <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${OPPORTUNITY[p.oportunidade].className}`}>{OPPORTUNITY[p.oportunidade].label}</span> : null}
          </SheetTitle>
          <SheetDescription>
            {[p.categoria, p.cidade && `${p.cidade}${p.uf ? `/${p.uf}` : ""}`, p.whatsapp ? `WhatsApp ${prettyPhone(p.whatsapp)}` : p.telefone ? `Fixo ${prettyPhone(p.telefone)}` : null, p.email].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-6 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!!busy || !iaReady} onClick={generate} className="gap-1.5 bg-blue-700 text-white hover:bg-blue-800" title={iaReady ? undefined : "IA não configurada (OPENAI_API_KEY)"}>
              {busy === "gerar" ? <Loader2 className="h-4 w-4 animate-spin" /> : p.mensagens ? <RefreshCw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              {busy === "gerar" ? "Analisando… (até 1 min)" : p.mensagens ? "Regenerar análise e mensagens" : "Gerar análise e mensagens"}
            </Button>
            {p.analisado_em ? <span className="text-xs text-slate-500">Gerado em {brDateTime(p.analisado_em)}{p.mensagens_editadas_em ? ` · editado em ${brDateTime(p.mensagens_editadas_em)}` : ""}</span> : null}
          </div>
          {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}

          {/* 1–4. Análise, oportunidades, serviço e justificativa */}
          {a ? (
            <section className="space-y-4 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Análise comercial</h3>
                <span className="text-xs text-slate-500">Confiança da análise: <strong className="text-slate-800">{a.confianca}</strong></span>
              </div>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div><dt className="text-slate-500">Segmento</dt><dd className="text-slate-900">{a.segmento || "—"}</dd></div>
                <div><dt className="text-slate-500">Porte estimado</dt><dd className="text-slate-900">{a.porte_estimado || "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-500">Presença digital</dt><dd className="text-slate-900">{a.presenca_digital || "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-500">Justificativa da classificação</dt><dd className="text-slate-900">{a.justificativa || "—"}</dd></div>
              </dl>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Fatos verificados</p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {a.fatos_verificados.map((f, i) => <li key={i} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />{f}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Hipóteses (não verificadas)</p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {a.oportunidades_presumidas.length ? a.oportunidades_presumidas.map((f, i) => <li key={i} className="flex gap-1.5"><CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />{f}</li>) : <li className="text-slate-400">Nenhuma.</li>}
                  </ul>
                </div>
              </div>
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Oportunidades e serviço recomendado</p>
                {a.oportunidades.length === 0 ? <p className="text-xs text-slate-500">Nenhuma oportunidade clara.</p> : a.oportunidades.map((o, i) => (
                  <div key={i} className="rounded-lg bg-slate-50 p-3 text-xs">
                    <p className="font-semibold text-slate-900">{i + 1}. {o.titulo}</p>
                    <p className="mt-1"><span className="text-slate-500">Serviço:</span> <strong className="text-blue-800">{o.servico}</strong></p>
                    <p className="mt-1"><span className="text-slate-500">Problema/oportunidade:</span> {o.problema}</p>
                    <p className="mt-1"><span className="text-slate-500">Motivo:</span> {o.motivo}</p>
                    <p className="mt-1"><span className="text-slate-500">Argumento sugerido:</span> {o.argumento}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
              Ainda sem análise. Clique em <strong>Gerar análise e mensagens</strong>: a IA usa só os dados da fonte e a leitura do site (quando existe),
              separa fatos de hipóteses, escolhe até 2 oportunidades e escreve o e-mail, o WhatsApp e os follow-ups.
            </p>
          )}

          {/* 5–9. Mensagens */}
          <section className="space-y-4">
            <h3 className="font-semibold">Mensagens</h3>
            <div className="space-y-2 rounded-xl border border-slate-200 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><Mail className="h-3.5 w-3.5" /> E-mail</p>
              <label className="block text-xs text-slate-500">Assunto<input value={messages.email_assunto} onChange={(e) => set("email_assunto", e.target.value)} className={fieldClass} /></label>
              <textarea value={messages.email_corpo} onChange={(e) => set("email_corpo", e.target.value)} className={`${fieldClass} min-h-48`} placeholder="Gere as mensagens ou escreva aqui." />
              <p className="text-[11px] text-slate-500">O rodapé com o link de descadastro entra automaticamente no envio.</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={`${messages.email_assunto}\n\n${messages.email_corpo}`} label="Copiar e-mail" />
                {mailLink ? <a href={mailLink} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Mail className="h-3.5 w-3.5" /> Abrir no e-mail</a> : null}
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-200 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</p>
              <textarea value={messages.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} className={`${fieldClass} min-h-36`} />
              <div className="flex flex-wrap gap-2">
                <CopyButton text={messages.whatsapp} label="Copiar WhatsApp" />
                {waLink ? <a href={waLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"><MessageCircle className="h-3.5 w-3.5" /> Abrir WhatsApp com a mensagem</a> : null}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {([["followup_48h", "Follow-up 48 h"], ["followup_5d", "Follow-up 5 dias"]] as const).map(([key, label]) => (
                <div key={key} className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <textarea value={messages[key]} onChange={(e) => set(key, e.target.value)} className={`${fieldClass} min-h-28`} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={messages[key]} label="Copiar" />
                    {p.whatsapp && messages[key] ? <a href={`https://wa.me/${p.whatsapp}?text=${encodeURIComponent(messages[key])}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a> : null}
                  </div>
                </div>
              ))}
            </div>
            {dirty ? (
              <div className="flex gap-2">
                <Button size="sm" disabled={!!busy} onClick={() => void run("salvar", () => prospecting.saveMessages(p.id, messages), "Mensagens salvas.")} className="bg-black text-white hover:bg-slate-900">{busy === "salvar" ? "Salvando…" : "Salvar mensagens"}</Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setMessages(p.mensagens ?? emptyMessages)}>Desfazer</Button>
              </div>
            ) : null}
          </section>

          {/* Registros */}
          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold">Registrar</h3>
            <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
              <select value={channel} onChange={(e) => setChannel(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" aria-label="Canal">
                <option value="whatsapp">WhatsApp</option>
                <option value="email">E-mail</option>
                <option value="telefone">Telefone</option>
                <option value="presencial">Presencial</option>
                <option value="outro">Outro</option>
              </select>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observação (opcional): o que foi dito, próximo passo…" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => registerAction("contato_manual", "Contato registrado.")} className="gap-1.5"><PhoneCall className="h-4 w-4" /> Contato realizado</Button>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => registerAction("resposta", "Resposta registrada: a empresa foi para o funil de Leads.")} className="gap-1.5"><Reply className="h-4 w-4" /> Resposta recebida</Button>
              <Button size="sm" disabled={!!busy} onClick={() => registerAction("interessado", "Marcada como interessada: lead qualificado no funil.")} className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"><ThumbsUp className="h-4 w-4" /> Interessado</Button>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => registerAction("sem_interesse", "Marcada como sem interesse.")} className="gap-1.5"><ThumbsDown className="h-4 w-4" /> Não interessado</Button>
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => registerAction("optout", "Pedido de não receber contatos registrado.")} className="gap-1.5 text-red-600"><Ban className="h-4 w-4" /> Não quer contato</Button>
              <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => registerAction("nota", "Anotação registrada.")}>Só anotar</Button>
            </div>
          </section>

          {/* LGPD e histórico */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-1.5 font-semibold"><History className="h-4 w-4" /> Histórico</h3>
            <p className="text-xs text-slate-500">
              Origem dos dados: <strong className="text-slate-700">{p.origem_dados ?? "não registrada"}</strong>
              {p.primeiro_contato_em ? ` · primeiro contato em ${brDateTime(p.primeiro_contato_em)}` : " · ainda não contatada"}
              {p.ultimo_contato_em && p.ultimo_contato_em !== p.primeiro_contato_em ? ` · último em ${brDateTime(p.ultimo_contato_em)}` : ""}
            </p>
            {dispatches.length ? (
              <ul className="space-y-1.5 text-xs">
                {dispatches.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <span>{STAGE_LABEL[d.etapa ?? 0]} · {d.canal === "whatsapp" ? "WhatsApp" : "e-mail"}</span>
                    <span className="text-slate-500">{d.status === "enviado" && d.enviado_em ? `enviado ${brDateTime(d.enviado_em)}` : d.status === "fila" ? "na fila" : d.status === "erro" ? `erro: ${d.erro ?? ""}` : `cancelado${d.erro ? `: ${d.erro}` : ""}`}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {history === null ? (
              <p className="text-xs text-slate-500">Carregando…</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum registro ainda.</p>
            ) : (
              <ul className="space-y-2 border-l-2 border-slate-200 pl-3 text-xs">
                {history.map((h) => (
                  <li key={h.id}>
                    <p className="font-medium text-slate-800">{INTERACTION_LABEL[h.tipo]}{h.canal ? ` · ${CHANNEL_LABEL[h.canal] ?? h.canal}` : ""} <span className="font-normal text-slate-400">· {brDateTime(h.created_at)}</span></p>
                    {h.descricao ? <p className="mt-0.5 whitespace-pre-line text-slate-600">{h.descricao}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
