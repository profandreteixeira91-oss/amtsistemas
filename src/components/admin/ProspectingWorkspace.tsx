import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Ban, CheckCircle2, CircleAlert, Download, ExternalLink, Loader2, Mail, MapPin, MessageCircle, Play, Search, Send, Sparkles, Star, Trash2, UserPlus, X,
} from "lucide-react";

import { ProspectIntelligenceSheet } from "@/components/admin/ProspectIntelligence";

import { Button } from "@/components/ui/button";
import { amtSupabase } from "@/integrations/amt-supabase/client";
import { timeAgo } from "@/lib/admin/monitor";
import {
  CAPITALS, CLOSED_PROSPECT, OPPORTUNITY, PROSPECT_STATUS, SEARCH_SUGGESTIONS, STAGE_LABEL, TEMPLATE_VARIABLES, WEEKDAYS, cancelDispatch, discardProspects, fillTemplate,
  loadProspecting, parseImport, prettyPhone, prospecting, saveProspectConfig, updateProspect,
  type Channel, type Dispatch, type Prospect, type ProspectConfig, type ProspectSearch, type ProspectingStatus, type SearchResult,
  type SearchSource,
} from "@/lib/admin/prospecting";
import { byScore, FAIXA_LABEL, prospectsCsv, SITE_LABEL } from "@/lib/admin/prospecting";

// Prospecção ativa: empresas sem site próprio (busca no OpenStreetMap ou no Google Maps, ou lista importada), primeiro
// contato automático por WhatsApp (número do suporte) e e-mail (Gmail), e quem responde vai para o funil de Leads. A fila
// sai pelo cron a cada 5 min, só com o canal ligado, no horário e dentro dos limites configurados.

type Tab = "empresas" | "buscar" | "importar" | "envios" | "config";
type Catalog = { id: string; nome: string };

const REFRESH_MS = 60000;
const ROW_LIMIT = 300;
const statusInfo = (s: string) => PROSPECT_STATUS.find((p) => p.key === s) ?? { label: s, className: "bg-slate-100 text-slate-600" };
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const brDateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
const inputClass = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-500";

function StatusPill({ status }: { status: string }) {
  const s = statusInfo(status);
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${s.className}`}>{s.label}</span>;
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <span title={detail} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />} {label}
    </span>
  );
}

export function ProspectingWorkspace() {
  const [tab, setTab] = useState<Tab>("empresas");
  const [prospects, setProspects] = useState<Prospect[] | null>(null);
  const [searches, setSearches] = useState<ProspectSearch[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [config, setConfig] = useState<ProspectConfig | null>(null);
  const [status, setStatus] = useState<ProspectingStatus | null>(null);
  const [catalog, setCatalog] = useState<Catalog[]>([]);
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await loadProspecting();
      setProspects(data.prospects);
      setSearches(data.searches);
      setDispatches(data.dispatches);
      setConfig(data.config);
    } catch (e) {
      setMessage(errorText(e, "Não foi possível carregar a prospecção."));
      setProspects((p) => p ?? []);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setStatus(await prospecting.status().catch(() => null));
  }, []);

  useEffect(() => {
    void refresh();
    void refreshStatus();
    void amtSupabase.from("manager_sistemas").select("id,nome").eq("ativo", true).order("nome").then(({ data }) => setCatalog((data ?? []) as Catalog[]));
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh, refreshStatus]);

  async function runNow() {
    setRunning(true);
    setMessage("");
    try {
      const r = await prospecting.runNow();
      setMessage(`Rodada feita — WhatsApp: ${r.whatsapp}; e-mail: ${r.email}; respostas conferidas: ${r.respostas.verificadas} (${r.respostas.responderam} responderam, ${r.respostas.sair} pediram para sair).`);
      await Promise.all([refresh(), refreshStatus()]);
    } catch (e) {
      setMessage(errorText(e, "Não foi possível processar agora."));
    } finally {
      setRunning(false);
    }
  }

  const all = useMemo(() => prospects ?? [], [prospects]);
  const counts = useMemo(() => {
    const by = (s: string) => all.filter((p) => p.status === s).length;
    const contacted = all.filter((p) => ["contatada", "respondeu", "optout"].includes(p.status)).length;
    return {
      total: all.length,
      withWhatsapp: all.filter((p) => p.whatsapp).length,
      queue: dispatches.filter((d) => d.status === "fila").length,
      replied: by("respondeu"),
      contacted,
      rate: contacted ? Math.round((by("respondeu") / contacted) * 100) : null,
    };
  }, [all, dispatches]);

  const cards: Array<[string, string, string]> = [
    ["Empresas encontradas", String(counts.total), `${counts.withWhatsapp} com celular/WhatsApp`],
    ["Na fila", String(counts.queue), "Saem no próximo horário permitido"],
    [
      "Enviados hoje",
      status ? `${status.enviados_hoje.whatsapp} + ${status.enviados_hoje.email}` : "…",
      status ? `WhatsApp (hoje até ${status.limite_hoje.whatsapp}) + e-mail (hoje até ${status.limite_hoje.email})` : "",
    ],
    ["Responderam", String(counts.replied), counts.rate === null ? "Nenhum contato feito ainda" : `${counts.rate}% das contatadas`],
  ];

  const tabs: Array<[Tab, string]> = [["empresas", "Empresas"], ["buscar", "Buscar empresas"], ["importar", "Importar lista"], ["envios", "Envios"], ["config", "Configurações"]];

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Prospecção</h2>
          <p className="mt-1 text-sm text-slate-500">Empresas sem site (busca no mapa ou lista importada) e o primeiro contato por WhatsApp e e-mail. Quem responde vai para Leads.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status ? (
            <>
              <Check ok label={status.google ? "OpenStreetMap + Google" : "OpenStreetMap"} detail={status.google ? "Busca grátis no OpenStreetMap e no Google Maps (chave configurada)" : "Busca grátis no OpenStreetMap. O Google Maps entra quando o segredo GOOGLE_PLACES_API_KEY for cadastrado."} />
              <Check ok={status.whatsapp_conectado} label="WhatsApp" detail={status.whatsapp_conectado ? `Instância ${status.instancia} conectada` : "WhatsApp do suporte desconectado ou não configurado"} />
              {config?.ia_motor === "local" ? (
                <Check
                  ok={localAiOnline(status.ia_local_visto_em)}
                  label="IA local"
                  detail={status.ia_local_visto_em ? `O PC pediu empresas ${timeAgo(status.ia_local_visto_em)} · ${status.rodada.ia_pendentes} esperando mensagem` : "O PC ainda não se conectou (ferramentas/ia-local)"}
                />
              ) : (
                <Check ok={status.ia} label="IA" detail={status.ia ? "OpenAI funcionando para as análises e mensagens" : status.ia_erro ?? "Falta o segredo OPENAI_API_KEY"} />
              )}
              <Check ok={!!status.gmail} label="Gmail" detail={status.gmail ?? "Faltam os segredos GMAIL_USER e GMAIL_APP_PASSWORD"} />
            </>
          ) : null}
          <Button onClick={() => void runNow()} disabled={running} variant="outline" className="gap-2" title="Roda agora a mesma rotina do agendamento (respeita liga/desliga, horário, limites e intervalos)">
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Processar agora
          </Button>
        </div>
      </div>

      {message ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} aria-label="Fechar" className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
        </div>
      ) : null}

      {status && !status.ia && config?.ia_motor === "openai" ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">A IA está fora do ar: as mensagens personalizadas não podem ser geradas.</p>
          <p className="mt-1">{status.ia_erro ?? "Falta o segredo OPENAI_API_KEY."}</p>
          {config?.exigir_personalizada ? (
            <p className="mt-1">
              Com “Só enviar mensagens personalizadas” ligado (Configurações), nenhuma empresa entra na fila enquanto isso. Renove a chave
              ou desligue essa opção para enviar o Modelo geral.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value, detail]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">{prospects === null ? "…" : value}</p>
            <p className="mt-1 text-[11px] text-slate-400">{detail}</p>
          </div>
        ))}
      </div>

      {config ? (
        <p className="text-xs text-slate-500">
          Envio automático: WhatsApp <strong className={config.whatsapp_ativo ? "text-emerald-700" : "text-slate-700"}>{config.whatsapp_ativo ? "ligado" : "desligado"}</strong> · e-mail{" "}
          <strong className={config.email_ativo ? "text-emerald-700" : "text-slate-700"}>{config.email_ativo ? "ligado" : "desligado"}</strong>
          {status ? ` · ${status.dentro_do_horario ? "dentro do horário de envio" : "fora do horário de envio"}` : ""}
          {config.ultima_execucao ? ` · última rodada ${timeAgo(config.ultima_execucao)}` : ""}
          {" · "}rodada automática <strong className={config.rodada_ativa ? "text-emerald-700" : "text-slate-700"}>{config.rodada_ativa ? "ligada" : "desligada"}</strong>
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === key ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "empresas" ? (
        <ProspectsPanel prospects={prospects} dispatches={dispatches} catalog={catalog} iaReady={status?.ia ?? false} onChanged={refresh} onMessage={setMessage} />
      ) : tab === "buscar" ? (
        <SearchPanel status={status} searches={searches} catalog={catalog} onDone={async () => { await refresh(); setTab("empresas"); }} onMessage={setMessage} />
      ) : tab === "importar" ? (
        <ImportPanel catalog={catalog} onDone={async () => { await refresh(); setTab("empresas"); }} onMessage={setMessage} />
      ) : tab === "envios" ? (
        <DispatchPanel dispatches={dispatches} prospects={all} onChanged={refresh} onMessage={setMessage} />
      ) : config ? (
        <SettingsPanel config={config} status={status} onSaved={async () => { await Promise.all([refresh(), refreshStatus()]); }} onMessage={setMessage} />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Configuração ainda não criada no banco.</div>
      )}
    </section>
  );
}

/* --------------------------------- Empresas --------------------------------- */

function ProspectsPanel({
  prospects, dispatches, catalog, iaReady, onChanged, onMessage,
}: {
  prospects: Prospect[] | null;
  dispatches: Dispatch[];
  catalog: Catalog[];
  iaReady: boolean;
  onChanged: () => Promise<void>;
  onMessage: (m: string) => void;
}) {
  const [opportunity, setOpportunity] = useState("");
  const [faixa, setFaixa] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ativas");
  const [uf, setUf] = useState("");
  const [onlyWhatsapp, setOnlyWhatsapp] = useState(false);
  const [onlyEmail, setOnlyEmail] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const all = prospects ?? [];
  const ufs = useMemo(() => [...new Set(all.map((p) => p.uf).filter(Boolean) as string[])].sort(), [all]);
  const filtered = all.filter((p) => {
    const term = search.trim().toLowerCase();
    const text = [p.nome, p.categoria, p.cidade, p.endereco, p.telefone, p.email].join(" ").toLowerCase();
    const statusOk = status === "todas" || (status === "ativas" ? !CLOSED_PROSPECT.includes(p.status) : p.status === status);
    const opportunityOk = !opportunity || (opportunity === "sem" ? !p.oportunidade : p.oportunidade === opportunity);
    const faixaOk = !faixa || (faixa === "sem" ? !p.faixa : p.faixa === faixa);
    return statusOk && opportunityOk && faixaOk && (!uf || p.uf === uf) && (!onlyWhatsapp || p.whatsapp) && (!onlyEmail || p.email) && (!term || text.includes(term));
  });
  // Lista priorizada: os mais quentes primeiro (nota da rodada).
  filtered.sort(byScore);
  const visible = filtered.slice(0, ROW_LIMIT);
  const open = all.find((p) => p.id === openId) ?? null;
  const allVisibleSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function enqueue(canais: Channel[]) {
    setBusy(true);
    try {
      const r = await prospecting.enqueue([...selected], canais);
      onMessage(
        `${r.na_fila} envio(s) na fila.` +
          (r.sem_contato ? ` ${r.sem_contato} sem ${canais.length === 1 ? (canais[0] === "whatsapp" ? "WhatsApp" : "e-mail") : "o contato do canal"}.` : "") +
          (r.ja_enviado ? ` ${r.ja_enviado} já tinham envio nesse canal.` : "") +
          (r.bloqueadas ? ` ${r.bloqueadas} bloqueada(s) (descartada, respondeu, sem interesse ou pediu para sair).` : "") +
          (r.sem_mensagem
            ? ` ${r.sem_mensagem} sem mensagem personalizada: ${
                iaReady
                  ? "gere as mensagens antes (botão “Gerar mensagens (IA)”)."
                  : "a IA está fora do ar (veja o aviso no topo); renove a chave da OpenAI ou desligue “Só enviar mensagens personalizadas” em Configurações."
              }`
            : ""),
      );
      setSelected(new Set());
      await onChanged();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível colocar na fila."));
    } finally {
      setBusy(false);
    }
  }

  /** Análise + mensagens para as selecionadas, uma de cada vez (até 30 por vez). */
  async function generateSelected() {
    const ids = [...selected].slice(0, 30);
    const already = all.filter((p) => ids.includes(p.id) && p.mensagens).length;
    if (already && !window.confirm(`${already} das selecionadas já têm mensagens. Gerar de novo substitui a análise e o que foi editado. Continuar?`)) return;
    setBusy(true);
    let failed = 0;
    let lastError = "";
    setProgress({ done: 0, total: ids.length, failed: 0 });
    for (let i = 0; i < ids.length; i++) {
      try {
        await prospecting.analyze(ids[i]);
      } catch (e) {
        failed++;
        lastError = errorText(e, "erro");
      }
      setProgress({ done: i + 1, total: ids.length, failed });
    }
    setProgress(null);
    setBusy(false);
    onMessage(`Mensagens geradas para ${ids.length - failed} de ${ids.length} empresa(s).${failed ? ` Falharam ${failed}: ${lastError}` : ""}${selected.size > 30 ? " Só as 30 primeiras foram processadas." : ""}`);
    await onChanged();
  }

  async function discard() {
    if (!window.confirm(`Descartar ${selected.size} empresa(s)? Envios na fila delas são cancelados.`)) return;
    setBusy(true);
    try {
      await discardProspects([...selected]);
      setSelected(new Set());
      await onChanged();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível descartar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, categoria, cidade, telefone ou e-mail" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-950 outline-none focus:border-blue-500" />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-950" aria-label="Situação">
          <option value="ativas">Em prospecção</option>
          <option value="todas">Todas</option>
          {PROSPECT_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label} ({all.filter((p) => p.status === s.key).length})</option>)}
        </select>
        <select value={uf} onChange={(e) => setUf(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-950" aria-label="UF">
          <option value="">Todas as UFs</option>
          {ufs.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select value={opportunity} onChange={(e) => setOpportunity(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-950" aria-label="Oportunidade">
          <option value="">Toda oportunidade</option>
          <option value="alta">Oportunidade alta ({all.filter((p) => p.oportunidade === "alta").length})</option>
          <option value="media">Oportunidade média ({all.filter((p) => p.oportunidade === "media").length})</option>
          <option value="baixa">Oportunidade baixa ({all.filter((p) => p.oportunidade === "baixa").length})</option>
          <option value="sem">Sem análise ({all.filter((p) => !p.oportunidade).length})</option>
        </select>
        <select value={faixa} onChange={(e) => setFaixa(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-950" aria-label="Faixa da nota">
          <option value="">Toda nota</option>
          <option value="quente">Quentes, 70+ ({all.filter((p) => p.faixa === "quente").length})</option>
          <option value="morno">Mornos, 40 a 69 ({all.filter((p) => p.faixa === "morno").length})</option>
          <option value="frio">Frios, até 39 ({all.filter((p) => p.faixa === "frio").length})</option>
          <option value="sem">Sem nota ({all.filter((p) => !p.faixa).length})</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {([["Com WhatsApp", onlyWhatsapp, setOnlyWhatsapp], ["Com e-mail", onlyEmail, setOnlyEmail]] as const).map(([label, on, set]) => (
          <button key={label} type="button" onClick={() => set(!on)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{label}</button>
        ))}
        <span className="text-xs text-slate-500">{filtered.length} empresa(s){filtered.length > ROW_LIMIT ? ` — mostrando as ${ROW_LIMIT} de maior nota` : ""}</span>
        <button type="button" disabled={!filtered.length} onClick={() => downloadCsv(prospectsCsv(filtered))} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50" title="Lista com os filtros de agora, da maior para a menor nota">
          <Download className="h-3.5 w-3.5" /> Exportar CSV
        </button>
      </div>

      {selected.size > 0 ? (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm shadow-sm">
          <strong className="mr-2 text-blue-900">{selected.size} selecionada(s)</strong>
          <Button size="sm" disabled={busy || !iaReady} onClick={() => void generateSelected()} className="gap-1.5 bg-violet-700 text-white hover:bg-violet-800" title={iaReady ? "Análise comercial e mensagens personalizadas pela IA" : "IA não configurada (OPENAI_API_KEY)"}>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {progress ? `Gerando ${progress.done}/${progress.total}…` : "Gerar mensagens (IA)"}
          </Button>
          <Button size="sm" disabled={busy} onClick={() => void enqueue(["whatsapp"])} className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"><MessageCircle className="h-4 w-4" /> Fila WhatsApp</Button>
          <Button size="sm" disabled={busy} onClick={() => void enqueue(["email"])} className="gap-1.5 bg-blue-700 text-white hover:bg-blue-800"><Mail className="h-4 w-4" /> Fila e-mail</Button>
          <Button size="sm" disabled={busy} onClick={() => void enqueue(["whatsapp", "email"])} variant="outline" className="gap-1.5"><Send className="h-4 w-4" /> Os dois</Button>
          <Button size="sm" disabled={busy} onClick={() => void discard()} variant="outline" className="gap-1.5 text-red-600"><Trash2 className="h-4 w-4" /> Descartar</Button>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs text-blue-800 hover:underline">Limpar seleção</button>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-[28px_1.5fr_1fr_120px] items-center gap-3 border-b border-slate-200 px-4 py-3 text-xs font-medium uppercase tracking-wide text-slate-500">
            <input type="checkbox" checked={allVisibleSelected} onChange={() => setSelected(allVisibleSelected ? new Set() : new Set(visible.map((p) => p.id)))} aria-label="Selecionar todas" />
            <span>Empresa</span>
            <span>Contato</span>
            <span>Situação</span>
          </div>
          {prospects === null ? (
            <div className="p-10 text-center text-sm text-slate-500">Carregando empresas…</div>
          ) : visible.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">{all.length ? "Nenhuma empresa com esses filtros." : "Nenhuma empresa ainda. Comece em “Buscar empresas” ou “Importar lista”."}</div>
          ) : (
            visible.map((p) => (
              <div key={p.id} className={`grid grid-cols-[28px_1.5fr_1fr_120px] items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50 ${openId === p.id ? "bg-blue-50/60" : ""}`}>
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Selecionar ${p.nome}`} />
                <button type="button" onClick={() => setOpenId(p.id)} className="min-w-0 text-left">
                  <p className="truncate font-medium text-slate-950">{p.nome}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{[p.categoria, p.cidade && `${p.cidade}${p.uf ? `/${p.uf}` : ""}`].filter(Boolean).join(" · ")}</p>
                  {p.motivos?.length ? <p className="mt-0.5 truncate text-[11px] text-slate-400">{p.motivos.join(" · ")}</p> : null}
                </button>
                <button type="button" onClick={() => setOpenId(p.id)} className="min-w-0 text-left text-xs">
                  <p className={`truncate ${p.whatsapp ? "text-emerald-700" : "text-slate-500"}`}>{p.whatsapp ? `WhatsApp ${prettyPhone(p.whatsapp)}` : `Fixo ${prettyPhone(p.telefone)}`}</p>
                  <p className="mt-0.5 truncate text-slate-400">{p.email ?? "sem e-mail"}</p>
                </button>
                <div className="flex flex-col items-start gap-1">
                  <StatusPill status={p.status} />
                  {p.faixa ? <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${FAIXA_LABEL[p.faixa].className}`}>{FAIXA_LABEL[p.faixa].label} {p.nota}</span> : null}
                  {p.oportunidade ? <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium ${OPPORTUNITY[p.oportunidade].className}`}>{OPPORTUNITY[p.oportunidade].label.replace("Oportunidade ", "")}</span> : null}
                </div>
              </div>
            ))
          )}
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {!open ? (
            <div className="flex min-h-64 items-center justify-center text-center text-sm text-slate-500">Selecione uma empresa para ver os dados, completar o e-mail e acompanhar os envios.</div>
          ) : (
            <ProspectDetail key={open.id} prospect={open} dispatches={dispatches.filter((d) => d.empresa_id === open.id)} catalog={catalog} iaReady={iaReady} onChanged={onChanged} onMessage={onMessage} />
          )}
        </aside>
      </div>
    </div>
  );
}

function ProspectDetail({
  prospect: p, dispatches, catalog, iaReady, onChanged, onMessage,
}: {
  prospect: Prospect;
  dispatches: Dispatch[];
  catalog: Catalog[];
  iaReady: boolean;
  onChanged: () => Promise<void>;
  onMessage: (m: string) => void;
}) {
  const [email, setEmail] = useState(p.email ?? "");
  const [notes, setNotes] = useState(p.observacoes ?? "");
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sistema = catalog.find((c) => c.id === p.sistema_id)?.nome ?? null;
  const closed = CLOSED_PROSPECT.includes(p.status);
  const top = p.analise?.oportunidades?.[0];

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      if (ok) onMessage(ok);
      await onChanged();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível concluir."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-slate-950">{p.nome}</h3>
          <StatusPill status={p.status} />
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{[p.categoria, sistema && `foco: ${sistema}`, `encontrada em ${new Date(p.created_at).toLocaleDateString("pt-BR")}`].filter(Boolean).join(" · ")}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {p.google_maps_url ? (
          <a href={p.google_maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><MapPin className="h-3.5 w-3.5" /> Google Maps</a>
        ) : null}
        {p.rede_social ? (
          <a href={p.rede_social} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><ExternalLink className="h-3.5 w-3.5" /> Rede social</a>
        ) : null}
        {p.whatsapp ? (
          <a href={`https://wa.me/${p.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"><MessageCircle className="h-3.5 w-3.5" /> Abrir WhatsApp</a>
        ) : null}
        {p.lead_id ? (
          <Link to="/admin/leads" search={{ lead: p.lead_id }} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"><UserPlus className="h-3.5 w-3.5" /> Ver no funil</Link>
        ) : null}
      </div>

      <dl className="space-y-2 text-xs">
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Telefone</dt><dd className="text-slate-950">{prettyPhone(p.telefone)}{p.whatsapp ? " (celular)" : " (fixo)"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Endereço</dt><dd className="text-right text-slate-950">{p.endereco ?? "—"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Google</dt><dd className="inline-flex items-center gap-1 text-slate-950">{p.avaliacao != null ? <><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {Number(p.avaliacao).toLocaleString("pt-BR")} ({p.total_avaliacoes ?? 0})</> : "sem avaliações"}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Site</dt><dd className="truncate text-slate-950">{p.website ?? "não tem"}</dd></div>
      </dl>

      <label className="block">
        <span className="text-xs text-slate-500">E-mail (o Google Maps não informa; confira no Instagram ou no Google)</span>
        <div className="mt-1 flex gap-2">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contato@empresa.com.br" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-500" />
          {email.trim() !== (p.email ?? "") ? (
            <Button size="sm" disabled={busy} onClick={() => void act(() => updateProspect(p.id, { email: email.trim().toLowerCase() || null }), "E-mail salvo.")} className="bg-black text-white hover:bg-slate-900">Salvar</Button>
          ) : null}
        </div>
      </label>

      <label className="block">
        <span className="text-xs text-slate-500">Anotações</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-500" />
      </label>
      {notes !== (p.observacoes ?? "") ? (
        <Button size="sm" disabled={busy} onClick={() => void act(() => updateProspect(p.id, { observacoes: notes || null }), "Anotações salvas.")} className="bg-black text-white hover:bg-slate-900">Salvar anotações</Button>
      ) : null}

      <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-800">Mensagens de prospecção</p>
          {p.faixa ? <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${FAIXA_LABEL[p.faixa].className}`}>{FAIXA_LABEL[p.faixa].label} · nota {p.nota}</span> : null}
          {p.oportunidade ? <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${OPPORTUNITY[p.oportunidade].className}`}>{OPPORTUNITY[p.oportunidade].label}</span> : null}
        </div>
        {p.motivos?.length || p.situacao_site ? (
          <p className="text-[11px] text-slate-600">
            {[p.situacao_site && SITE_LABEL[p.situacao_site], ...(p.motivos ?? [])].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {top ? <p className="text-xs text-slate-700"><strong>{top.servico}</strong> — {top.problema}</p> : <p className="text-xs text-slate-500">Análise comercial, e-mail, WhatsApp e follow-ups personalizados pela IA.</p>}
        <Button size="sm" onClick={() => setSheetOpen(true)} className="w-full gap-1.5 bg-violet-700 text-white hover:bg-violet-800">
          <Sparkles className="h-4 w-4" /> {p.mensagens ? "Ver e editar mensagens" : "Gerar mensagens"}
        </Button>
      </div>
      <ProspectIntelligenceSheet prospect={p} dispatches={dispatches} open={sheetOpen} onOpenChange={setSheetOpen} onChanged={onChanged} onMessage={onMessage} iaReady={iaReady} />

      {!closed ? (
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm("Marcar que esta empresa não quer contato? Ela nunca mais recebe envios.")) void act(() => prospecting.optout(p.id)); }} className="gap-1.5"><Ban className="h-4 w-4" /> Não quer contato</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => discardProspects([p.id]))} className="gap-1.5 text-red-600"><Trash2 className="h-4 w-4" /> Descartar</Button>
          </div>
        </div>
      ) : p.status === "descartada" ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => updateProspect(p.id, { status: "nova" }))}>Voltar para a prospecção</Button>
      ) : null}

      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Envios</p>
        {dispatches.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Nenhum envio. Selecione a empresa na lista e coloque na fila.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {dispatches.map((d) => (
              <li key={d.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">{d.canal === "whatsapp" ? <MessageCircle className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />} {d.canal === "whatsapp" ? "WhatsApp" : "E-mail"}</span>
                  <DispatchStatus d={d} />
                </div>
                {d.erro ? <p className="mt-1 text-red-600">{d.erro}</p> : null}
                {d.mensagem ? <p className="mt-1 line-clamp-3 whitespace-pre-line text-slate-500">{d.mensagem}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function DispatchStatus({ d }: { d: Dispatch }) {
  const map = {
    fila: ["Na fila", "bg-amber-50 text-amber-800"],
    enviado: [`Enviado ${brDateTime(d.enviado_em)}`, "bg-emerald-50 text-emerald-700"],
    erro: ["Erro", "bg-red-50 text-red-700"],
    cancelado: ["Cancelado", "bg-slate-100 text-slate-500"],
  } as const;
  const [label, cls] = map[d.status];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>;
}

/* ---------------------------------- Buscar ---------------------------------- */

function resultMessage(r: SearchResult, semSite: boolean, prefix: string) {
  return (
    `${prefix}: ${r.encontradas} empresa(s), ${r.novas} nova(s) na lista` +
    (r.com_site ? `, ${r.com_site} com site${semSite ? " (ignoradas)" : ""}` : "") +
    (r.duplicadas ? `, ${r.duplicadas} já estavam na lista` : "") +
    (r.sem_telefone ? `, ${r.sem_telefone} sem telefone nem e-mail` : "") +
    "." + (r.erro ? ` Atenção: ${r.erro}` : "")
  );
}

function SearchPanel({
  status, searches, catalog, onDone, onMessage,
}: {
  status: ProspectingStatus | null;
  searches: ProspectSearch[];
  catalog: Catalog[];
  onDone: () => Promise<void>;
  onMessage: (m: string) => void;
}) {
  const google = status?.google ?? false;
  const categories = status?.categorias_osm ?? [];
  const [fonte, setFonte] = useState<SearchSource>("osm");
  const [categoria, setCategoria] = useState("");
  const [termo, setTermo] = useState("");
  const [cidades, setCidades] = useState("");
  const [semSite, setSemSite] = useState(true);
  const [sistemaId, setSistemaId] = useState("");
  const [busy, setBusy] = useState(false);
  const maxCities = fonte === "osm" ? 10 : 30;
  const list = cidades.split(/[\n;]+/).map((c) => c.trim()).filter(Boolean);
  const ready = list.length > 0 && (fonte === "google" ? termo.trim().length >= 3 : !!categoria || termo.trim().length >= 3);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await prospecting.search({ fonte, termo: termo.trim(), categoria: fonte === "osm" ? categoria || null : null, cidades: list.slice(0, maxCities), somente_sem_site: semSite, sistema_id: sistemaId || null });
      onMessage(resultMessage(r, semSite, "Busca concluída"));
      await onDone();
    } catch (err) {
      onMessage(errorText(err, "Não foi possível buscar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p className="text-sm font-medium text-slate-700">Onde buscar</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {([
              ["osm", "OpenStreetMap", "Grátis. Cobertura menor: muitos negócios pequenos não estão no mapa ou estão sem telefone."],
              ["google", "Google Maps", google ? "Cobertura maior. Cada página de 20 resultados conta na cota do Google." : "Indisponível: falta a chave do Google (GOOGLE_PLACES_API_KEY)."],
            ] as const).map(([key, label, detail]) => (
              <button
                key={key}
                type="button"
                disabled={key === "google" && !google}
                onClick={() => setFonte(key)}
                className={`rounded-lg border p-3 text-left disabled:cursor-not-allowed disabled:opacity-50 ${fonte === key ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}
              >
                <span className="text-sm font-semibold text-slate-900">{label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{detail}</span>
              </button>
            ))}
          </div>
        </div>

        {fonte === "osm" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Categoria
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={inputClass}>
                <option value="">Todas (exige parte do nome)</option>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Nome contém (opcional)
              <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="ex.: jiu, barbearia, pizzaria" className={inputClass} />
            </label>
          </div>
        ) : (
          <>
            <label className="block text-sm font-medium text-slate-700">
              Tipo de negócio
              <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="ex.: academia de jiu-jitsu" className={inputClass} />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SEARCH_SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => setTermo(s)} className={`rounded-full border px-2.5 py-1 text-xs ${termo === s ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{s}</button>
              ))}
            </div>
          </>
        )}

        <label className="block text-sm font-medium text-slate-700">
          Cidades (uma por linha, no formato Cidade/UF — até {maxCities} por busca)
          <textarea value={cidades} onChange={(e) => setCidades(e.target.value)} placeholder={"Campinas/SP\nRibeirão Preto/SP"} className={`${inputClass} min-h-28`} />
        </label>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => setCidades(CAPITALS.join("\n"))} className="rounded-full border border-slate-200 px-2.5 py-1 text-slate-600 hover:bg-slate-50">Todas as capitais</button>
          <span className={list.length > maxCities ? "text-amber-700" : "text-slate-500"}>
            {list.length} cidade(s){list.length > maxCities ? ` — só as ${maxCities} primeiras entram nesta busca` : ""}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Sistema em foco (opcional)
            <select value={sistemaId} onChange={(e) => setSistemaId(e.target.value)} className={inputClass}>
              <option value="">Nenhum (site + gestão)</option>
              {catalog.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </label>
          <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={semSite} onChange={(e) => setSemSite(e.target.checked)} /> Só empresas sem site próprio
          </label>
        </div>
        <p className="text-xs text-slate-500">
          Instagram, Facebook e Linktree não contam como site. Entram só empresas com telefone ou e-mail, sem repetir quem já está na lista.
          {fonte === "osm" ? " No OpenStreetMap, empresa “sem site” às vezes só não tem o site cadastrado no mapa." : ""}
        </p>
        <Button type="submit" disabled={busy || !ready} className="gap-2 bg-blue-700 text-white hover:bg-blue-800">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {busy ? "Buscando… (pode levar até 2 minutos)" : "Buscar empresas"}
        </Button>
      </form>

      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold">Últimas buscas e importações</h3>
        {searches.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhuma busca ainda.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {searches.map((s) => (
              <li key={s.id} className="border-b border-slate-100 pb-3 text-xs last:border-0">
                <p className="font-medium text-slate-900">{s.termo}</p>
                {s.cidades.length ? (
                  <p className="mt-0.5 truncate text-slate-500" title={s.cidades.join(", ")}>{s.cidades.length > 2 ? `${s.cidades.slice(0, 2).join(", ")} e mais ${s.cidades.length - 2}` : s.cidades.join(", ")}</p>
                ) : null}
                <p className="mt-1 text-slate-500">{s.status === "processando" ? "Em andamento…" : `${s.novas} novas · ${s.encontradas} encontradas · ${s.com_site} com site`} · {brDateTime(s.created_at)}</p>
                {s.erro ? <p className="mt-1 text-red-600">{s.erro}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

/* ------------------------------ Importar lista ------------------------------ */

const IMPORT_EXAMPLE = "nome\twhatsapp\temail\tcidade\tuf\tcategoria\tinstagram\nBarbearia do João\t(19) 99999-0000\t\tCampinas\tSP\tBarbearia\t@barbeariadojoao";

function ImportPanel({ catalog, onDone, onMessage }: { catalog: Catalog[]; onDone: () => Promise<void>; onMessage: (m: string) => void }) {
  const [text, setText] = useState("");
  const [origem, setOrigem] = useState("");
  const [sistemaId, setSistemaId] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => (text.trim() ? parseImport(text) : null), [text]);

  async function readFile(file: File) {
    if (!/\.(csv|txt|tsv)$/i.test(file.name)) {
      onMessage("Envie um arquivo .csv (no Excel/Google Planilhas: Arquivo › Fazer download › CSV) ou cole as linhas no quadro.");
      return;
    }
    setText(await file.text());
    if (!origem) setOrigem(file.name.replace(/\.[^.]+$/, ""));
  }

  async function submit() {
    if (!parsed?.rows.length) return;
    setBusy(true);
    try {
      const r = await prospecting.importList(parsed.rows.slice(0, 2000), origem.trim(), sistemaId || null);
      onMessage(resultMessage(r, false, "Importação concluída"));
      setText("");
      await onDone();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível importar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h3 className="font-semibold">Colar da planilha ou subir CSV</h3>
          <p className="mt-1 text-xs text-slate-500">Selecione as células na planilha (com a linha de títulos), copie e cole aqui. Colunas reconhecidas: nome, whatsapp/celular, telefone, e-mail, cidade, uf, categoria, instagram, site, endereço.</p>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={IMPORT_EXAMPLE} className={`${inputClass} min-h-56 font-mono text-xs`} />
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            Escolher arquivo .csv
            <input type="file" accept=".csv,.txt,.tsv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ""; }} />
          </label>
          <button type="button" onClick={() => setText(IMPORT_EXAMPLE)} className="text-xs text-blue-700 hover:underline">Ver exemplo</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            De onde veio a lista (opcional)
            <input value={origem} onChange={(e) => setOrigem(e.target.value)} placeholder="ex.: feira de franquias, indicação" className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Sistema em foco (opcional)
            <select value={sistemaId} onChange={(e) => setSistemaId(e.target.value)} className={inputClass}>
              <option value="">Nenhum (site + gestão)</option>
              {catalog.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </label>
        </div>
        <Button disabled={busy || !parsed?.rows.length} onClick={() => void submit()} className="gap-2 bg-blue-700 text-white hover:bg-blue-800">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {busy ? "Importando…" : parsed?.rows.length ? `Importar ${Math.min(parsed.rows.length, 2000)} empresa(s)` : "Importar"}
        </Button>
      </div>

      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold">Prévia</h3>
        {!parsed ? (
          <p className="mt-3 text-sm text-slate-500">Cole a lista para conferir aqui antes de importar.</p>
        ) : parsed.error ? (
          <p className="mt-3 text-sm text-red-600">{parsed.error}</p>
        ) : (
          <>
            <p className="mt-2 text-xs text-slate-500">{parsed.rows.length} linha(s) · colunas: {parsed.columns.join(", ")}{parsed.rows.length > 2000 ? " · só as 2.000 primeiras entram" : ""}</p>
            <ul className="mt-3 space-y-2">
              {parsed.rows.slice(0, 8).map((r, i) => (
                <li key={i} className="rounded-lg border border-slate-100 p-2 text-xs">
                  <p className="font-medium text-slate-900">{r.nome}</p>
                  <p className="text-slate-500">{[r.whatsapp || r.telefone, r.email, r.cidade && `${r.cidade}${r.uf ? `/${r.uf}` : ""}`].filter(Boolean).join(" · ") || "sem contato"}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-slate-500">Linhas sem telefone nem e-mail, e contatos que já estão na lista, são ignorados. Celular com 9 dígitos vira WhatsApp automaticamente.</p>
          </>
        )}
      </aside>
    </div>
  );
}

/* ---------------------------------- Envios ---------------------------------- */

function DispatchPanel({
  dispatches, prospects, onChanged, onMessage,
}: {
  dispatches: Dispatch[];
  prospects: Prospect[];
  onChanged: () => Promise<void>;
  onMessage: (m: string) => void;
}) {
  const [filter, setFilter] = useState<"todos" | Dispatch["status"]>("fila");
  const [channel, setChannel] = useState<"todos" | Channel>("todos");
  const names = useMemo(() => new Map(prospects.map((p) => [p.id, p.nome])), [prospects]);
  const list = dispatches.filter((d) => (filter === "todos" || d.status === filter) && (channel === "todos" || d.canal === channel));
  const count = (s: Dispatch["status"]) => dispatches.filter((d) => d.status === s).length;

  async function cancel(id: string) {
    try {
      await cancelDispatch(id);
      await onChanged();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível cancelar."));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([["fila", `Na fila (${count("fila")})`], ["enviado", `Enviados (${count("enviado")})`], ["erro", `Com erro (${count("erro")})`], ["cancelado", `Cancelados (${count("cancelado")})`], ["todos", "Todos"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setFilter(key)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${filter === key ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{label}</button>
        ))}
        <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} className="ml-auto rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700" aria-label="Canal">
          <option value="todos">WhatsApp e e-mail</option>
          <option value="whatsapp">Só WhatsApp</option>
          <option value="email">Só e-mail</option>
        </select>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {list.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Nada aqui.</div>
        ) : (
          list.slice(0, ROW_LIMIT).map((d) => (
            <div key={d.id} className="flex flex-col gap-2 border-b border-slate-100 px-5 py-3 text-sm last:border-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-950">{names.get(d.empresa_id) ?? "Empresa"}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {STAGE_LABEL[d.etapa ?? 0]} · {d.canal === "whatsapp" ? `WhatsApp ${prettyPhone(d.destino)}` : `E-mail ${d.destino ?? ""}`} · na fila desde {brDateTime(d.created_at)}
                </p>
                {d.erro ? <p className="mt-0.5 text-xs text-red-600">{d.erro}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <DispatchStatus d={d} />
                {d.status === "fila" ? <button type="button" onClick={() => void cancel(d.id)} className="text-xs text-slate-500 hover:text-red-600">Cancelar</button> : null}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function downloadCsv(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `prospeccao-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------- Configurações ------------------------------- */

/** A IA local do PC pediu empresas na última hora? (o PC pergunta a cada 15 minutos enquanto está ligado) */
function localAiOnline(seen: string | null | undefined) {
  return !!seen && Date.now() - new Date(seen).getTime() < 3600_000;
}

const todayBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Rodada automática: busca no mapa, mensagens pela IA, fila e envio, sem ninguém clicar. */
function AutoRoundCard({ config, status, form, set, busy, save }: {
  config: ProspectConfig; status: ProspectingStatus | null; form: ProspectConfig; busy: boolean;
  set: <K extends keyof ProspectConfig>(key: K, value: ProspectConfig[K]) => void;
  save: (patch?: Partial<ProspectConfig>) => Promise<void>;
}) {
  const r = config.rodada_resultado;
  const categorias = (status?.categorias_osm ?? []).filter((c) => c.key !== "artes_marciais");
  return (
    <div className="space-y-4 rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Rodada automática</h3>
          <p className="mt-1 text-xs text-slate-500">
            Sozinha, a cada 5 minutos: busca empresas sem site no OpenStreetMap e, com a chave, no Google Places (gráficas, comunicação
            visual e óticas primeiro; Alagoas e depois as capitais e cidades médias do Nordeste), confere o site, dá a nota de 0 a 100
            (quente, morno, frio), a IA escreve as mensagens dos mais quentes primeiro, elas entram na fila e saem pelos canais ligados,
            dentro dos limites e do horário. Busca de novo quando a fila tem menos que os dias de reserva.
          </p>
        </div>
        <button type="button" disabled={busy} onClick={() => void save({ rodada_ativa: !config.rodada_ativa, ...(!config.rodada_ativa && !config.aquecimento_inicio ? { aquecimento_inicio: todayBR() } : {}) })} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${config.rodada_ativa ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
          {config.rodada_ativa ? "Ligada" : "Desligada"}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-medium text-slate-700">
          Quem escreve as mensagens
          <select value={form.ia_motor} onChange={(e) => set("ia_motor", e.target.value as ProspectConfig["ia_motor"])} className={inputClass}>
            <option value="local">IA local do PC (grátis)</option>
            <option value="openai">OpenAI (paga)</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Reserva (dias de envio)
          <input type="number" min={1} max={14} value={form.rodada_reserva_dias} onChange={(e) => set("rodada_reserva_dias", Math.max(1, Math.min(14, Number(e.target.value) || 1)))} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Aquecimento desde
          <input type="date" value={form.aquecimento_inicio ?? ""} onChange={(e) => set("aquecimento_inicio", e.target.value || null)} className={inputClass} />
        </label>
      </div>
      <p className="text-[11px] text-slate-500">
        Aquecimento: os limites do dia começam em 30% e chegam ao máximo em 3 semanas (WhatsApp e Gmail novos caem menos em spam e bloqueio).
        {status ? ` Hoje: até ${status.limite_hoje.whatsapp} WhatsApp e ${status.limite_hoje.email} e-mails.` : ""}
        {form.ia_motor === "local" ? " IA local: o PC precisa estar ligado para as mensagens serem escritas; o envio continua com o que já estiver pronto." : ""}
      </p>
      <div>
        <p className="text-sm font-medium text-slate-700">Segmentos</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {categorias.map((c) => {
            const on = form.rodada_categorias.includes(c.key);
            return (
              <button key={c.key} type="button" onClick={() => set("rodada_categorias", on ? form.rodada_categorias.filter((k) => k !== c.key) : [...form.rodada_categorias, c.key])} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{c.label}</button>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-slate-500">Artes marciais fica fora: as academias de luta são prospectadas pelo Dojo Manager (AMT Social).</p>
      </div>
      {status ? (
        <p className="text-xs text-slate-600">
          Alvos buscados: <strong>{status.rodada.buscados}</strong> de {status.rodada.alvos} · esperando mensagem da IA: <strong>{status.rodada.ia_pendentes}</strong> · na fila: <strong>{status.rodada.na_fila}</strong>
          {status.faixas ? ` · a contatar: ${status.faixas.quente} quentes, ${status.faixas.morno} mornos, ${status.faixas.frio} frios` : ""}
          {status.google_mes ? ` · Google no mês: ${status.google_mes.buscas}/${status.google_mes.limite_buscas} buscas e ${status.google_mes.detalhes}/${status.google_mes.limite_detalhes} avaliações` : ""}
          {r?.em ? ` · última rodada ${timeAgo(r.em)}` : ""}
          {r?.busca?.alvo ? ` · última busca: ${r.busca.alvo}${r.busca.erro ? ` (falhou: ${r.busca.erro})` : ` (${r.busca.novas ?? 0} novas)`}` : ""}
        </p>
      ) : null}
    </div>
  );
}

function SettingsPanel({ config, status, onSaved, onMessage }: { config: ProspectConfig; status: ProspectingStatus | null; onSaved: () => Promise<void>; onMessage: (m: string) => void }) {
  const [form, setForm] = useState(config);
  const [busy, setBusy] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(config);
  const set = <K extends keyof ProspectConfig>(key: K, value: ProspectConfig[K]) => setForm((f) => ({ ...f, [key]: value }));
  const example = { nome: "Barbearia do João", cidade: "Campinas", uf: "SP", categoria: "Barbearia" };

  useEffect(() => setForm(config), [config]);

  async function save(patch?: Partial<ProspectConfig>) {
    setBusy(true);
    try {
      const next = { ...form, ...patch };
      if (next.whatsapp_ativo && !config.whatsapp_ativo && !window.confirm("Ligar o envio automático pelo WhatsApp do suporte? Se muitas pessoas denunciarem as mensagens, o WhatsApp pode bloquear o número — e com ele o atendimento, o assistente virtual e o follow-up do teste. Comece com poucos envios por dia.")) return;
      if (next.rodada_ativa && !config.rodada_ativa && !window.confirm("Ligar a rodada automática? A busca, as mensagens e a fila passam a andar sozinhas, e as mensagens saem pelos canais ligados, sem revisão uma a uma.")) return;
      if (next.followup_ativo && !config.followup_ativo && !window.confirm("Ligar os follow-ups automáticos? Quem foi contatado e não respondeu recebe o follow-up de 48 h e, depois, o de 5 dias, com os textos gerados para cada empresa. A sequência para quando a empresa responde ou pede para sair.")) return;
      const { whatsapp_ativo, email_ativo, limite_whatsapp_dia, limite_email_dia, intervalo_whatsapp_min, intervalo_email_min, hora_inicio, hora_fim, dias_semana, remetente_nome, modelo_whatsapp, assunto_email, modelo_email, followup_ativo, exigir_personalizada, finalidade, rodada_ativa, rodada_categorias, rodada_reserva_dias, aquecimento_inicio, ia_motor } = next;
      await saveProspectConfig({ whatsapp_ativo, email_ativo, limite_whatsapp_dia, limite_email_dia, intervalo_whatsapp_min, intervalo_email_min, hora_inicio, hora_fim, dias_semana, remetente_nome, modelo_whatsapp, assunto_email, modelo_email, followup_ativo, exigir_personalizada, finalidade, rodada_ativa, rodada_categorias, rodada_reserva_dias, aquecimento_inicio, ia_motor });
      onMessage("Configuração salva.");
      await onSaved();
    } catch (e) {
      onMessage(errorText(e, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  async function test(kind: Channel) {
    setBusy(true);
    try {
      if (kind === "whatsapp") await prospecting.testWhatsapp(testPhone);
      else await prospecting.testEmail(testEmail);
      onMessage(kind === "whatsapp" ? "Mensagem de teste enviada pelo WhatsApp (modelo salvo)." : "E-mail de teste enviado (modelo salvo).");
    } catch (e) {
      onMessage(errorText(e, "O teste falhou."));
    } finally {
      setBusy(false);
    }
  }

  const number = (key: "limite_whatsapp_dia" | "limite_email_dia" | "intervalo_whatsapp_min" | "intervalo_email_min" | "hora_inicio" | "hora_fim", label: string, min: number, max: number) => (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input type="number" min={min} max={max} value={form[key]} onChange={(e) => set(key, Math.max(min, Math.min(max, Number(e.target.value) || min)))} className={inputClass} />
    </label>
  );

  return (
    <div className="space-y-5">
      <AutoRoundCard config={config} status={status} form={form} set={set} busy={busy} save={save} />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">WhatsApp automático</h3>
              <p className="mt-1 text-xs text-slate-500">Sai pelo número do suporte (Evolution). A mensagem e as respostas ficam na caixa “AMT Sistemas” de /admin › WhatsApp, fora das conversas do Dojo; o assistente só agradece e chama a equipe. Quem responder vira lead; quem responder SAIR não recebe mais nada.</p>
            </div>
            <button type="button" disabled={busy} onClick={() => void save({ whatsapp_ativo: !config.whatsapp_ativo })} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${config.whatsapp_ativo ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
              {config.whatsapp_ativo ? "Ligado" : "Desligado"}
            </button>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Risco: mensagens não solicitadas podem ser denunciadas e o WhatsApp pode bloquear o número do suporte. Comece com até 10–20 por dia, intervalos longos e uma mensagem curta e pessoal.
          </div>
          <div className="grid grid-cols-2 gap-3">
            {number("limite_whatsapp_dia", "Máximo por dia", 0, 200)}
            {number("intervalo_whatsapp_min", "Intervalo mínimo (min)", 3, 240)}
          </div>
          <p className="text-[11px] text-slate-500">O intervalo real varia entre 1× e 2× o mínimo, para não parecer robô. O agendamento roda a cada 5 minutos.</p>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">E-mail automático</h3>
              <p className="mt-1 text-xs text-slate-500">Sai pela conta do Gmail (SMTP com senha de app), com link para não receber mais. Respostas chegam na caixa do Gmail: marque a empresa como “Respondeu” para levar ao funil.</p>
            </div>
            <button type="button" disabled={busy} onClick={() => void save({ email_ativo: !config.email_ativo })} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${config.email_ativo ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
              {config.email_ativo ? "Ligado" : "Desligado"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {number("limite_email_dia", "Máximo por dia", 0, 400)}
            {number("intervalo_email_min", "Intervalo mínimo (min)", 1, 240)}
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Nome do remetente
            <input value={form.remetente_nome} onChange={(e) => set("remetente_nome", e.target.value)} className={inputClass} />
          </label>
          <p className="text-[11px] text-slate-500">Conta @gmail.com comum: o Google limita a cerca de 500 e-mails por dia e pode bloquear envios em massa. Mantenha o volume baixo.</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Follow-ups automáticos</h3>
              <p className="mt-1 text-xs text-slate-500">Para quem foi contatado e não respondeu: o follow-up de 48 h e, depois, o de 5 dias do primeiro contato, no mesmo canal, com os textos gerados para a empresa. Para quando há resposta, interesse, “não interessado” ou pedido para sair.</p>
            </div>
            <button type="button" disabled={busy} onClick={() => void save({ followup_ativo: !config.followup_ativo })} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${config.followup_ativo ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
              {config.followup_ativo ? "Ligado" : "Desligado"}
            </button>
          </div>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" className="mt-1" checked={form.exigir_personalizada} onChange={(e) => set("exigir_personalizada", e.target.checked)} />
            <span>Só enviar mensagens personalizadas pela IA <span className="block text-xs text-slate-500">Empresa sem mensagem gerada não entra na fila. Desmarcado, usa os modelos gerais abaixo.</span></span>
          </label>
        </div>
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold">Finalidade do contato (LGPD)</h3>
          <textarea value={form.finalidade} onChange={(e) => set("finalidade", e.target.value)} className={`${inputClass} min-h-24 text-xs`} />
          <p className="text-[11px] text-slate-500">Registro da base legal e da finalidade. Cada empresa guarda a origem dos dados e o histórico de contatos; pedidos para sair vão para a lista de supressão e bloqueiam qualquer novo envio.</p>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold">Quando enviar</h3>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map(([day, label]) => {
            const on = form.dias_semana.includes(day);
            return (
              <button key={day} type="button" onClick={() => set("dias_semana", on ? form.dias_semana.filter((d) => d !== day) : [...form.dias_semana, day].sort())} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{label}</button>
            );
          })}
        </div>
        <div className="grid max-w-md grid-cols-2 gap-3">
          {number("hora_inicio", "Das (hora)", 0, 23)}
          {number("hora_fim", "Até (hora)", 1, 24)}
        </div>
        <p className="text-[11px] text-slate-500">Horário de Brasília.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold">Modelo geral do WhatsApp</h3>
          <p className="text-[11px] text-slate-500">Usado só quando “Só enviar mensagens personalizadas” estiver desmarcado e a empresa não tiver mensagem gerada.</p>
          <textarea value={form.modelo_whatsapp} onChange={(e) => set("modelo_whatsapp", e.target.value)} className={`${inputClass} min-h-48 font-mono text-xs`} />
          <p className="text-[11px] text-slate-500">Variáveis: {TEMPLATE_VARIABLES.join(" ")} · *negrito* e _itálico_ do WhatsApp. A linha do SAIR é trocada pela fixa no envio (“Se não quiser receber contato da AMT Sistemas, é só responder SAIR.”).</p>
          <div className="rounded-lg bg-[#e7ffdb] p-3 text-xs whitespace-pre-line text-slate-800">{fillTemplate(form.modelo_whatsapp, example, null)}</div>
          <div className="flex gap-2">
            <input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="Seu WhatsApp com DDD" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <Button size="sm" variant="outline" disabled={busy || dirty || !testPhone} onClick={() => void test("whatsapp")} title={dirty ? "Salve antes de testar" : undefined}>Testar</Button>
          </div>
        </div>
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold">Modelo geral do e-mail</h3>
          <label className="block text-sm font-medium text-slate-700">
            Assunto
            <input value={form.assunto_email} onChange={(e) => set("assunto_email", e.target.value)} className={inputClass} />
          </label>
          <textarea value={form.modelo_email} onChange={(e) => set("modelo_email", e.target.value)} className={`${inputClass} min-h-40 font-mono text-xs`} />
          <p className="text-[11px] text-slate-500">Variáveis: {TEMPLATE_VARIABLES.join(" ")}. O rodapé com o link de descadastro é incluído automaticamente.</p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
            <p className="font-semibold">{fillTemplate(form.assunto_email, example, null)}</p>
            <p className="mt-2 whitespace-pre-line">{fillTemplate(form.modelo_email, example, null)}</p>
          </div>
          <div className="flex gap-2">
            <input value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="Seu e-mail" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <Button size="sm" variant="outline" disabled={busy || dirty || !testEmail} onClick={() => void test("email")} title={dirty ? "Salve antes de testar" : undefined}>Testar</Button>
          </div>
        </div>
      </div>

      <div className="sticky bottom-3 flex items-center gap-3">
        <Button disabled={busy || !dirty} onClick={() => void save()} className="bg-black text-white hover:bg-slate-900">{busy ? "Salvando…" : "Salvar configurações"}</Button>
        {dirty ? <Button variant="outline" disabled={busy} onClick={() => setForm(config)}>Desfazer</Button> : null}
        {config.ultimo_resultado ? (
          <span className="text-xs text-slate-500">Última rodada: WhatsApp {config.ultimo_resultado.whatsapp ?? "—"} · e-mail {config.ultimo_resultado.email ?? "—"}</span>
        ) : null}
      </div>
    </div>
  );
}
