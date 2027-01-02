import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Download,
  Minus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/admin/monitor";
import {
  DEVICE_LABEL,
  addDays,
  change,
  countryName,
  daysBetween,
  downloadCsv,
  fillSeries,
  formatDay,
  formatNumber,
  groupJourneys,
  loadRecentVisits,
  loadVisitsReport,
  percent,
  toCsv,
  todaySP,
  type ChartBucket,
  type DeviceKind,
  type HeatCell,
  type Journey,
  type VisitFilters,
  type VisitRow,
  type VisitsReport,
} from "@/lib/admin/visits";
import { VISIT_SITES, VISIT_SITE_IDS, type VisitSiteId } from "@/lib/admin/visit-sites";

// Visitas do site: quantas pessoas viram cada site da AMT (AMT Sistemas e AMT Dojo Manager, src/lib/admin/visit-sites.ts),
// de onde vieram, o que leram, em que aparelho e quando. Filtros no topo valem para o relatório todo; clicar numa
// linha filtra por ela. Contagem própria, sem cookies nem IP, só de pessoas (o contador de cada site espera o primeiro
// gesto de quem está na página).

type Preset = "today" | "yesterday" | "7" | "30" | "90" | "custom";
type Tab = "overview" | "pages" | "sources" | "audience" | "recent";

const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: "today", label: "Hoje" },
  { id: "yesterday", label: "Ontem" },
  { id: "7", label: "7 dias" },
  { id: "30", label: "30 dias" },
  { id: "90", label: "90 dias" },
  { id: "custom", label: "Personalizado" },
];

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Visão geral" },
  { id: "pages", label: "Páginas" },
  { id: "sources", label: "Origens" },
  { id: "audience", label: "Público" },
  { id: "recent", label: "Visitas recentes" },
];

const REFRESH_MS = 60000;
const RECENT_REFRESH_MS = 30000;
const PRESET_KEY = "amt-admin-visitas-periodo-v2";
const SITE_KEY = "amt-admin-visitas-site";
const MAX_DAYS = 400;
const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function presetRange(preset: Preset, today: string): { from: string; to: string } | null {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "7":
      return { from: addDays(today, -6), to: today };
    case "30":
      return { from: addDays(today, -29), to: today };
    case "90":
      return { from: addDays(today, -89), to: today };
    default:
      return null;
  }
}

function previousLabel(preset: Preset, days: number): string {
  if (preset === "today") return "ontem";
  if (preset === "yesterday") return "anteontem";
  return days === 1 ? "o dia anterior" : `os ${days} dias anteriores`;
}

// ---------- peças ----------

function Delta({
  value,
  against,
  goodWhen = "up",
}: {
  value: number | null;
  against: string;
  goodWhen?: "up" | "down";
}) {
  if (value === null)
    return <p className="mt-1 text-xs text-slate-400">Sem base para comparar com {against}</p>;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  const good = goodWhen === "up" ? value > 0 : value < 0;
  const tone = value === 0 ? "text-slate-500" : good ? "text-emerald-700" : "text-red-700";
  return (
    <p className={`mt-1 inline-flex items-center gap-1 text-xs ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {value > 0 ? "+" : ""}
      {value}% <span className="text-slate-500">vs. {against}</span>
    </p>
  );
}

function Kpi({
  label,
  value,
  hint,
  delta,
  against,
  goodWhen,
}: {
  label: string;
  value: string;
  hint: string;
  delta: number | null;
  against: string;
  goodWhen?: "up" | "down";
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" title={hint}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{value}</p>
      {value !== "—" && <Delta value={delta} against={against} goodWhen={goodWhen} />}
    </div>
  );
}

function Card({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-950">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} className="gap-1.5">
      <Download className="h-3.5 w-3.5" aria-hidden />
      CSV
    </Button>
  );
}

/** Colunas por dia (ou por hora num dia só): uma série só, visualizações, com os visitantes no tooltip. */
function VisitsChart({ buckets }: { buckets: ChartBucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const max = Math.max(1, ...buckets.map((b) => b.views));
  const step =
    max <= 4
      ? 1
      : Math.ceil(max / 4 / Math.pow(10, Math.floor(Math.log10(max / 4)))) *
        Math.pow(10, Math.floor(Math.log10(max / 4)));
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  // Um rótulo do eixo a cada ~60 px, para as datas não se sobreporem no celular.
  const labelEvery = Math.max(
    1,
    Math.ceil(buckets.length / Math.max(2, Math.floor((width - 40) / 60))),
  );
  const active = hover === null ? null : buckets[hover];

  return (
    <div className="relative" ref={wrapRef}>
      <div className="flex h-56 gap-2">
        <div className="relative w-8 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0"
              style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}
            >
              {formatNumber(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {ticks.map((t) => (
            <span
              key={t}
              className={`absolute inset-x-0 border-t ${t === 0 ? "border-slate-300" : "border-dashed border-slate-100"}`}
              style={{ bottom: `${(t / top) * 100}%` }}
            />
          ))}
          <div
            className="absolute inset-0 flex items-end gap-[2px]"
            onMouseLeave={() => setHover(null)}
          >
            {buckets.map((b, i) => (
              <button
                key={b.key}
                type="button"
                aria-label={`${b.tooltip}: ${b.views} visualizações, ${b.visitors} visitantes`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="group flex h-full min-w-0 flex-1 items-end focus:outline-none"
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-colors ${b.views === 0 ? "" : hover === i ? "bg-blue-700" : "bg-blue-600"} group-focus-visible:ring-2 group-focus-visible:ring-blue-300`}
                  style={{ height: b.views === 0 ? 0 : `max(3px, ${(b.views / top) * 100}%)` }}
                />
              </button>
            ))}
          </div>
          {active && hover !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${((hover + 0.5) / buckets.length) * 100}%`,
                transform: `translate(${hover < buckets.length / 4 ? "-10%" : hover > (buckets.length * 3) / 4 ? "-90%" : "-50%"}, -100%)`,
              }}
            >
              <p className="font-medium capitalize text-slate-950">{active.tooltip}</p>
              <p className="mt-1 tabular-nums text-slate-700">
                {formatNumber(active.views)} visualizações
              </p>
              <p className="tabular-nums text-slate-500">
                {formatNumber(active.visitors)} visitantes
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-10 mt-2 flex gap-[2px] text-[11px] text-slate-400">
        {buckets.map((b, i) => (
          <span
            key={b.key}
            className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center"
          >
            {i % labelEvery === 0 ? b.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Lista com barra proporcional atrás de cada linha; a linha clicável filtra o relatório. */
function RankedList({
  rows,
  metric,
  metricLabel,
  format = (label) => label,
  onPick,
  active,
  limit,
  empty = "Nenhuma visita no período.",
}: {
  rows: VisitRow[];
  metric: "views" | "visitors" | "entries";
  metricLabel: string;
  format?: (label: string) => string;
  onPick?: (label: string) => void;
  active?: string;
  limit?: number;
  empty?: string;
}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...shown.map((r) => r[metric] ?? 0));
  if (!shown.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div>
      <p className="mb-1 text-right text-xs text-slate-400">{metricLabel}</p>
      <ul className="space-y-1">
        {shown.map((r) => {
          const name = format(r.label);
          const value = r[metric] ?? 0;
          const body = (
            <>
              <span
                className={`absolute inset-y-0 left-0 rounded-md ${active === r.label ? "bg-blue-100" : "bg-blue-50"}`}
                style={{ width: `${(value / max) * 100}%` }}
              />
              <span className="relative min-w-0 truncate text-slate-800">{name}</span>
              <span className="relative shrink-0 font-medium tabular-nums text-slate-950">
                {formatNumber(value)}
              </span>
            </>
          );
          const cls =
            "relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-md px-2.5 py-1.5 text-left text-sm";
          const title = `${name}: ${formatNumber(r.views)} visualizações · ${formatNumber(r.visitors)} visitantes`;
          return (
            <li key={r.label}>
              {onPick ? (
                <button
                  type="button"
                  className={`${cls} hover:ring-1 hover:ring-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300`}
                  title={`${title} · clique para filtrar`}
                  onClick={() => onPick(r.label)}
                >
                  {body}
                </button>
              ) : (
                <div className={cls} title={title}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type Column<T> = {
  key: string;
  label: string;
  value: (row: T) => number | string;
  render?: (row: T) => ReactNode;
  numeric?: boolean;
  hint?: string;
};

/** Tabela com ordenação por coluna; a linha clicável filtra o relatório. */
function SortTable<T>({
  rows,
  columns,
  initialSort,
  rowKey,
  onPick,
  empty = "Nenhuma visita no período.",
}: {
  rows: T[];
  columns: Column<T>[];
  initialSort: string;
  rowKey: (row: T) => string;
  onPick?: (row: T) => void;
  empty?: string;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({
    key: initialSort,
    desc: true,
  });
  const col = columns.find((c) => c.key === sort.key) ?? columns[0];
  const sorted = useMemo(() => {
    const list = [...rows];
    list.sort((a, b) => {
      const va = col.value(a);
      const vb = col.value(b);
      const cmp =
        typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "pt-BR");
      return sort.desc ? -cmp : cmp;
    });
    return list;
  }, [rows, col, sort.desc]);

  if (!rows.length) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="max-h-[560px] overflow-auto rounded-lg border border-slate-100">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="sticky top-0 z-[1] bg-slate-50 text-xs text-slate-500">
          <tr>
            {columns.map((c) => {
              const on = c.key === sort.key;
              return (
                <th
                  key={c.key}
                  className={`px-3 py-2 font-medium ${c.numeric ? "text-right" : ""}`}
                  aria-sort={on ? (sort.desc ? "descending" : "ascending") : "none"}
                  title={c.hint}
                >
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1 hover:text-slate-900 ${on ? "text-slate-900" : ""}`}
                    onClick={() =>
                      setSort((s) => ({
                        key: c.key,
                        desc: s.key === c.key ? !s.desc : c.numeric !== false,
                      }))
                    }
                  >
                    {c.label}
                    {on &&
                      (sort.desc ? (
                        <ChevronDown className="h-3 w-3" aria-hidden />
                      ) : (
                        <ChevronUp className="h-3 w-3" aria-hidden />
                      ))}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={rowKey(row)}
              className={`border-t border-slate-100 ${onPick ? "cursor-pointer hover:bg-blue-50/60" : ""}`}
              onClick={onPick ? () => onPick(row) : undefined}
              title={onPick ? "Clique para filtrar o relatório por esta linha" : undefined}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`px-3 py-2 ${c.numeric ? "text-right tabular-nums text-slate-900" : "text-slate-800"}`}
                >
                  {c.render ? c.render(row) : c.value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HEAT_STEPS = [
  "bg-blue-100",
  "bg-blue-200",
  "bg-blue-300",
  "bg-blue-400",
  "bg-blue-500",
  "bg-blue-600",
  "bg-blue-700",
];

/** Mapa de calor dia da semana × hora (visitantes), uma cor só, do claro ao escuro. */
function HeatMap({ cells }: { cells: HeatCell[] }) {
  const byKey = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c]));
  const max = Math.max(0, ...cells.map((c) => c.visitors));
  const [hover, setHover] = useState<{ dow: number; hour: number } | null>(null);
  const active = hover ? byKey.get(`${hover.dow}-${hover.hour}`) : null;
  if (!max) return <p className="text-sm text-slate-500">Nenhuma visita no período.</p>;
  return (
    <div>
      <div className="overflow-x-auto">
        <div className="inline-grid min-w-full grid-cols-[2.5rem_repeat(24,minmax(14px,1fr))] gap-[2px] text-[10px] text-slate-400">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center tabular-nums">
              {h % 3 === 0 ? `${h}h` : ""}
            </span>
          ))}
          {WEEKDAYS.map((day, i) => (
            <div key={day} className="contents">
              <span className="pr-1 text-right leading-[18px] text-slate-500">{day}</span>
              {Array.from({ length: 24 }, (_, h) => {
                const cell = byKey.get(`${i + 1}-${h}`);
                const v = cell?.visitors ?? 0;
                const step = v
                  ? HEAT_STEPS[
                      Math.min(HEAT_STEPS.length - 1, Math.floor((v / max) * HEAT_STEPS.length))
                    ]
                  : "bg-slate-50";
                return (
                  <button
                    key={h}
                    type="button"
                    className={`h-[18px] rounded-[3px] ${step} focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300`}
                    aria-label={`${day}, ${h}h: ${v} visitantes`}
                    onMouseEnter={() => setHover({ dow: i + 1, hour: h })}
                    onFocus={() => setHover({ dow: i + 1, hour: h })}
                    onMouseLeave={() => setHover(null)}
                    onBlur={() => setHover(null)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <p className="tabular-nums">
          {hover
            ? `${WEEKDAYS[hover.dow - 1]}, ${hover.hour}h–${hover.hour}h59: ${formatNumber(active?.visitors ?? 0)} visitantes · ${formatNumber(active?.views ?? 0)} visualizações`
            : "Passe o mouse num quadrado para ver o número"}
        </p>
        <span className="inline-flex items-center gap-1">
          Menos
          {HEAT_STEPS.map((c) => (
            <span key={c} className={`h-3 w-3 rounded-[2px] ${c}`} />
          ))}
          Mais
        </span>
      </div>
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 py-1 pl-3 pr-1 text-xs font-medium text-blue-800">
      {label}
      <button
        type="button"
        onClick={onClear}
        className="rounded-full p-0.5 hover:bg-blue-100"
        aria-label={`Tirar o filtro ${label}`}
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </span>
  );
}

function JourneyCard({ j, pageName }: { j: Journey; pageName: (path: string) => string }) {
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
            {j.origin}
            {j.campaign ? ` · ${j.campaign}` : ""}
          </span>
          <span className="text-slate-500">
            {DEVICE_LABEL[j.device] ?? j.device} · {j.browser ?? "—"}
            {j.os ? ` · ${j.os}` : ""}
          </span>
          <span className="text-slate-500">{j.place}</span>
        </div>
        <span className="text-slate-400" title={new Date(j.last).toLocaleString("pt-BR")}>
          {timeAgo(j.last)}
        </span>
      </div>
      <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
        {j.pages.map((p, i) => (
          <li key={`${p.at}-${i}`} className="inline-flex items-center gap-1.5">
            {i > 0 && <span className="text-slate-300">→</span>}
            <span
              className="rounded-md bg-blue-50 px-2 py-0.5 text-slate-800"
              title={new Date(p.at).toLocaleTimeString("pt-BR")}
            >
              {pageName(p.path)}
            </span>
          </li>
        ))}
      </ol>
    </li>
  );
}

// ---------- tela ----------

export function VisitsWorkspace() {
  const [siteId, setSiteId] = useState<VisitSiteId>("amtsistemas");
  const [preset, setPreset] = useState<Preset>("7");
  const [custom, setCustom] = useState<{ from: string; to: string }>(() => {
    const t = todaySP();
    return { from: addDays(t, -29), to: t };
  });
  const [filters, setFilters] = useState<VisitFilters>({});
  const [tab, setTab] = useState<Tab>("overview");
  const [report, setReport] = useState<VisitsReport | null>(null);
  const [journeys, setJourneys] = useState<Journey[] | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [pageSearch, setPageSearch] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PRESET_KEY) as Preset | null;
      if (saved && PRESETS.some((p) => p.id === saved) && saved !== "custom") setPreset(saved);
      const savedSite = localStorage.getItem(SITE_KEY) as VisitSiteId | null;
      if (savedSite && VISIT_SITE_IDS.includes(savedSite)) setSiteId(savedSite);
    } catch {
      // sem armazenamento: 7 dias
    }
  }, []);

  const site = VISIT_SITES[siteId];
  const pageName = site.pageName;
  const areaName = site.areaLabel;
  const sitePageArea = site.pageArea;
  const sourceName = site.sourceLabel;
  const today = todaySP();
  const range = presetRange(preset, today) ?? custom;
  const days = daysBetween(range.from, range.to);
  const against = previousLabel(preset, days);

  const refresh = useCallback(
    async (id0: VisitSiteId, from: string, to: string, f: VisitFilters) => {
      const id = ++requestId.current;
      setLoading(true);
      try {
        const r = await loadVisitsReport(VISIT_SITES[id0], from, to, f);
        if (id !== requestId.current) return;
        setReport(r);
        setMessage("");
      } catch (error) {
        if (id === requestId.current) setMessage((error as Error).message);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [],
  );

  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    const f = JSON.parse(filterKey) as VisitFilters;
    void refresh(siteId, range.from, range.to, f);
    const timer = window.setInterval(
      () => void refresh(siteId, range.from, range.to, f),
      REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, [siteId, range.from, range.to, filterKey, refresh]);

  const refreshRecent = useCallback(async (id0: VisitSiteId) => {
    try {
      const s0 = VISIT_SITES[id0];
      setJourneys(groupJourneys(await loadRecentVisits(s0), s0));
    } catch (error) {
      setMessage((error as Error).message);
    }
  }, []);

  useEffect(() => {
    if (tab !== "recent") return;
    void refreshRecent(siteId);
    const timer = window.setInterval(() => void refreshRecent(siteId), RECENT_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [tab, siteId, refreshRecent]);

  function chooseSite(id: VisitSiteId) {
    if (id === siteId) return;
    setSiteId(id);
    setFilters({});
    setReport(null);
    setJourneys(null);
    setPageSearch("");
    try {
      localStorage.setItem(SITE_KEY, id);
    } catch {
      // só nesta visita
    }
  }

  function choosePreset(id: Preset) {
    setPreset(id);
    try {
      if (id !== "custom") localStorage.setItem(PRESET_KEY, id);
    } catch {
      // só nesta visita
    }
  }

  function setCustomDate(key: "from" | "to", value: string) {
    if (!value) return;
    setCustom((c) => {
      const next = { ...c, [key]: value > today ? today : value };
      if (next.from > next.to) next[key === "from" ? "to" : "from"] = next[key];
      if (daysBetween(next.from, next.to) > MAX_DAYS) {
        if (key === "from") next.to = addDays(next.from, MAX_DAYS - 1);
        else next.from = addDays(next.to, -(MAX_DAYS - 1));
      }
      return next;
    });
  }

  const pickPage = (path: string) => setFilters((f) => ({ ...f, page: path, area: undefined }));
  const pickArea = (area: string) => setFilters((f) => ({ ...f, area, page: undefined }));
  const pickSource = (source: string) => setFilters((f) => ({ ...f, source }));
  const pickDevice = (device: string) =>
    setFilters((f) => ({ ...f, device: device as DeviceKind }));

  const current = report;
  const buckets = useMemo(() => (current ? fillSeries(current) : []), [current]);
  const t = current?.totals;
  const p = current?.previous;
  const pagesPerVisitor = t && t.visitors ? t.views / t.visitors : 0;
  const prevPagesPerVisitor = p && p.visitors ? p.views / p.visitors : 0;
  const bounceRate = t ? percent(t.bounces, t.visitors) : null;
  const prevBounceRate = p ? percent(p.bounces, p.visitors) : null;

  const areaRows = useMemo(() => {
    const map = new Map<string, { views: number; entries: number }>();
    for (const row of current?.pages ?? []) {
      const area = sitePageArea(row.label);
      if (!area) continue;
      const acc = map.get(area) ?? { views: 0, entries: 0 };
      acc.views += row.views;
      acc.entries += row.entries ?? 0;
      map.set(area, acc);
    }
    return site.areas.filter((a) => map.has(a.id)).map((a) => ({ area: a.id, ...map.get(a.id)! }));
  }, [current, site, sitePageArea]);

  const pageRows = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    return (current?.pages ?? []).filter(
      (r) => !q || pageName(r.label).toLowerCase().includes(q) || r.label.includes(q),
    );
  }, [current, pageSearch, pageName]);

  const fileTag = `${range.from}_a_${range.to}`;
  const hasFilters = Boolean(filters.page || filters.area || filters.source || filters.device);

  const pageColumns: Column<VisitRow>[] = [
    {
      key: "name",
      label: "Página",
      value: (r) => pageName(r.label),
      numeric: false,
      render: (r) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-slate-900">{pageName(r.label)}</span>
          <span className="block truncate text-xs text-slate-400">{r.label}</span>
        </span>
      ),
    },
    {
      key: "area",
      label: "Área",
      value: (r) => {
        const a = sitePageArea(r.label);
        return a ? areaName(a) : "—";
      },
      numeric: false,
    },
    {
      key: "visitors",
      label: "Visitantes",
      value: (r) => r.visitors,
      numeric: true,
      render: (r) => formatNumber(r.visitors),
    },
    {
      key: "views",
      label: "Visualizações",
      value: (r) => r.views,
      numeric: true,
      render: (r) => formatNumber(r.views),
    },
    {
      key: "entries",
      label: "Chegadas",
      value: (r) => r.entries ?? 0,
      numeric: true,
      hint: "Vezes em que a visita começou nesta página",
      render: (r) => formatNumber(r.entries ?? 0),
    },
    {
      key: "bounce",
      label: "Saíram sem navegar",
      value: (r) => percent(r.bounces ?? 0, r.entries ?? 0) ?? -1,
      numeric: true,
      hint: "Das chegadas nesta página, quantas viram só ela e foram embora",
      render: (r) => {
        const v = percent(r.bounces ?? 0, r.entries ?? 0);
        return v === null ? <span className="text-slate-300">—</span> : `${v}%`;
      },
    },
  ];

  const sourceColumns: Column<VisitRow>[] = [
    { key: "name", label: "Origem", value: (r) => sourceName(r.label), numeric: false },
    {
      key: "visitors",
      label: "Visitantes",
      value: (r) => r.visitors,
      numeric: true,
      render: (r) => formatNumber(r.visitors),
    },
    {
      key: "entries",
      label: "Chegadas",
      value: (r) => r.entries ?? 0,
      numeric: true,
      render: (r) => formatNumber(r.entries ?? 0),
    },
    {
      key: "views",
      label: "Visualizações",
      value: (r) => r.views,
      numeric: true,
      render: (r) => formatNumber(r.views),
    },
    {
      key: "ppv",
      label: "Páginas por visitante",
      value: (r) => (r.visitors ? r.views / r.visitors : 0),
      numeric: true,
      render: (r) => formatNumber(r.visitors ? r.views / r.visitors : 0, 1),
    },
    {
      key: "bounce",
      label: "Saíram sem navegar",
      value: (r) => percent(r.bounces ?? 0, r.visitors) ?? -1,
      numeric: true,
      render: (r) => {
        const v = percent(r.bounces ?? 0, r.visitors);
        return v === null ? "—" : `${v}%`;
      },
    },
  ];

  const campaignColumns: Column<VisitRow>[] = [
    {
      key: "name",
      label: "Campanha · origem · mídia",
      value: (r) => r.label,
      numeric: false,
    },
    {
      key: "entries",
      label: "Chegadas",
      value: (r) => r.entries ?? 0,
      numeric: true,
      render: (r) => formatNumber(r.entries ?? 0),
    },
    {
      key: "visitors",
      label: "Visitantes",
      value: (r) => r.visitors,
      numeric: true,
      render: (r) => formatNumber(r.visitors),
    },
    {
      key: "bounce",
      label: "Saíram sem navegar",
      value: (r) => percent(r.bounces ?? 0, r.entries ?? 0) ?? -1,
      numeric: true,
      render: (r) => {
        const v = percent(r.bounces ?? 0, r.entries ?? 0);
        return v === null ? "—" : `${v}%`;
      },
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div
            className="mb-3 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm"
            role="group"
            aria-label="Site"
          >
            {VISIT_SITE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => chooseSite(id)}
                aria-pressed={siteId === id}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${siteId === id ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-950"}`}
              >
                {VISIT_SITES[id].label}
              </button>
            ))}
          </div>
          <h2 className="text-lg font-semibold text-slate-950">Visitas do site</h2>
          <p className="mt-1 text-sm text-slate-500">
            Todas as páginas públicas de {site.domain}, só visitas de pessoas.{" "}
            {formatDay(range.from)}
            {range.from !== range.to ? ` a ${formatDay(range.to)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700"
            title="Visitantes com página aberta nos últimos 5 minutos"
          >
            <span className="relative flex h-2 w-2">
              {report?.online ? (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              ) : null}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {report
              ? `${report.online} ${report.online === 1 ? "pessoa" : "pessoas"} no site agora`
              : "No site agora"}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void refresh(siteId, range.from, range.to, filters);
              if (tab === "recent") void refreshRecent(siteId);
            }}
            disabled={loading}
            className="gap-2"
            title="Atualizar agora"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden />
            <span className="sr-only sm:not-sr-only">Atualizar</span>
          </Button>
        </div>
      </div>

      {/* Filtros: valem para todas as abas. */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            role="group"
            aria-label="Período"
          >
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => choosePreset(item.id)}
                aria-pressed={preset === item.id}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${preset === item.id ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {preset === "custom" && (
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="date"
                aria-label="De"
                value={custom.from}
                max={today}
                min={addDays(today, -(MAX_DAYS - 1))}
                onChange={(e) => setCustomDate("from", e.target.value)}
                className="rounded-md border border-slate-200 px-2 py-1"
              />
              a
              <input
                type="date"
                aria-label="Até"
                value={custom.to}
                max={today}
                min={addDays(today, -(MAX_DAYS - 1))}
                onChange={(e) => setCustomDate("to", e.target.value)}
                className="rounded-md border border-slate-200 px-2 py-1"
              />
            </div>
          )}
          <select
            aria-label="Área do site"
            value={filters.area ?? ""}
            onChange={(e) =>
              e.target.value
                ? pickArea(e.target.value)
                : setFilters((f) => ({ ...f, area: undefined }))
            }
            className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
          >
            <option value="">Todas as áreas</option>
            {site.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Aparelho"
            value={filters.device ?? ""}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                device: (e.target.value || undefined) as DeviceKind | undefined,
              }))
            }
            className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
          >
            <option value="">Todos os aparelhos</option>
            {Object.entries(DEVICE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Filtrando por</span>
            {filters.page && (
              <FilterChip
                label={`Página: ${pageName(filters.page)}`}
                onClear={() => setFilters((f) => ({ ...f, page: undefined }))}
              />
            )}
            {filters.area && (
              <FilterChip
                label={`Área: ${areaName(filters.area)}`}
                onClear={() => setFilters((f) => ({ ...f, area: undefined }))}
              />
            )}
            {filters.source && (
              <FilterChip
                label={`Origem: ${sourceName(filters.source)}`}
                onClear={() => setFilters((f) => ({ ...f, source: undefined }))}
              />
            )}
            {filters.device && (
              <FilterChip
                label={`Aparelho: ${DEVICE_LABEL[filters.device]}`}
                onClear={() => setFilters((f) => ({ ...f, device: undefined }))}
              />
            )}
            <button
              type="button"
              onClick={() => setFilters({})}
              className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {message && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {message}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi
          label="Visitantes"
          value={t ? formatNumber(t.visitors) : "—"}
          hint={`Pessoas diferentes: ${site.visitorRule}`}
          delta={t && p ? change(t.visitors, p.visitors) : null}
          against={against}
        />
        <Kpi
          label="Visualizações de página"
          value={t ? formatNumber(t.views) : "—"}
          hint="Cada página aberta conta uma vez"
          delta={t && p ? change(t.views, p.views) : null}
          against={against}
        />
        <Kpi
          label="Chegadas ao site"
          value={t ? formatNumber(t.entries) : "—"}
          hint="Vezes em que alguém chegou ao site vindo de fora (Google, Instagram, link direto...)"
          delta={t && p ? change(t.entries, p.entries) : null}
          against={against}
        />
        <Kpi
          label="Páginas por visitante"
          value={t ? formatNumber(pagesPerVisitor, 1) : "—"}
          hint="Visualizações divididas pelos visitantes"
          delta={
            t && p && prevPagesPerVisitor
              ? change(Math.round(pagesPerVisitor * 10), Math.round(prevPagesPerVisitor * 10))
              : null
          }
          against={against}
        />
        <Kpi
          label="Saíram sem navegar"
          value={bounceRate === null ? (t ? "0%" : "—") : `${bounceRate}%`}
          hint="Visitantes que viram uma página só e foram embora (quanto menor, melhor)"
          delta={
            bounceRate !== null && prevBounceRate !== null
              ? change(bounceRate, prevBounceRate)
              : null
          }
          against={against}
          goodWhen="down"
        />
      </div>

      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist" aria-label="Seções">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === item.id ? "border-blue-600 text-slate-950" : "border-transparent text-slate-500 hover:text-slate-900"}`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {!current && !message ? (
        <div className="grid h-56 place-items-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
          Carregando...
        </div>
      ) : null}

      {current && tab === "overview" && (
        <div className="space-y-4">
          <Card
            title={`Visualizações ${days === 1 ? "por hora" : "por dia"}`}
            subtitle="Passe o mouse numa coluna para ver os visitantes"
          >
            <VisitsChart buckets={buckets} />
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-900">
                Ver como tabela
              </summary>
              <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">{days === 1 ? "Hora" : "Dia"}</th>
                      <th className="px-3 py-2 text-right font-medium">Visualizações</th>
                      <th className="px-3 py-2 text-right font-medium">Visitantes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets.map((b) => (
                      <tr key={b.key} className="border-t border-slate-100">
                        <td className="px-3 py-1.5 capitalize text-slate-700">{b.tooltip}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{b.views}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{b.visitors}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card
              title="Páginas mais vistas"
              action={
                <button
                  type="button"
                  className="text-xs font-medium text-blue-700 hover:underline"
                  onClick={() => setTab("pages")}
                >
                  Ver todas
                </button>
              }
            >
              <RankedList
                rows={current.pages}
                metric="views"
                metricLabel="Visualizações"
                format={pageName}
                onPick={pickPage}
                active={filters.page}
                limit={8}
              />
            </Card>
            <Card
              title="De onde vieram"
              action={
                <button
                  type="button"
                  className="text-xs font-medium text-blue-700 hover:underline"
                  onClick={() => setTab("sources")}
                >
                  Ver todas
                </button>
              }
            >
              <RankedList
                rows={current.sources}
                metric="visitors"
                metricLabel="Visitantes"
                format={sourceName}
                onPick={pickSource}
                active={filters.source}
                limit={8}
              />
            </Card>
            <Card title="Aparelhos">
              <RankedList
                rows={current.devices}
                metric="visitors"
                metricLabel="Visitantes"
                format={(l) => DEVICE_LABEL[l] ?? l}
                onPick={pickDevice}
                active={filters.device}
              />
            </Card>
          </div>
        </div>
      )}

      {current && tab === "pages" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {areaRows.map((a) => (
              <button
                key={a.area}
                type="button"
                onClick={() => pickArea(a.area)}
                className={`rounded-xl border bg-white p-4 text-left shadow-sm transition-colors hover:border-blue-300 ${filters.area === a.area ? "border-blue-400 ring-1 ring-blue-200" : "border-slate-200"}`}
                title="Clique para ver só esta área"
              >
                <p className="text-xs text-slate-500">{areaName(a.area)}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
                  {formatNumber(a.views)}
                  <span className="ml-1 text-xs font-normal text-slate-500">visualizações</span>
                </p>
                <p className="text-xs tabular-nums text-slate-500">
                  {formatNumber(a.entries)} chegadas
                </p>
              </button>
            ))}
          </div>
          <Card
            title="Todas as páginas"
            subtitle="Clique no título de uma coluna para ordenar e numa linha para filtrar o relatório"
            action={
              <div className="flex items-center gap-2">
                <label className="relative">
                  <Search
                    className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                    placeholder="Buscar página"
                    aria-label="Buscar página"
                    className="w-44 rounded-md border border-slate-200 py-1.5 pl-7 pr-2 text-xs"
                  />
                </label>
                <CsvButton
                  onClick={() =>
                    downloadCsv(
                      `visitas-${siteId}-paginas_${fileTag}.csv`,
                      toCsv(
                        [
                          "Página",
                          "Endereço",
                          "Área",
                          "Visitantes",
                          "Visualizações",
                          "Chegadas",
                          "Saíram sem navegar (%)",
                        ],
                        pageRows.map((r) => {
                          const a = sitePageArea(r.label);
                          return [
                            pageName(r.label),
                            r.label,
                            a ? areaName(a) : "",
                            r.visitors,
                            r.views,
                            r.entries ?? 0,
                            percent(r.bounces ?? 0, r.entries ?? 0) ?? "",
                          ];
                        }),
                      ),
                    )
                  }
                />
              </div>
            }
          >
            <SortTable
              rows={pageRows}
              columns={pageColumns}
              initialSort="views"
              rowKey={(r) => r.label}
              onPick={(r) => pickPage(r.label)}
            />
          </Card>
        </div>
      )}

      {current && tab === "sources" && (
        <div className="space-y-4">
          <Card
            title="Origens"
            subtitle="Buscadores, redes sociais, sites e links com campanha (utm_source). Clique numa linha para filtrar"
            action={
              <CsvButton
                onClick={() =>
                  downloadCsv(
                    `visitas-${siteId}-origens_${fileTag}.csv`,
                    toCsv(
                      [
                        "Origem",
                        "Visitantes",
                        "Chegadas",
                        "Visualizações",
                        "Saíram sem navegar (%)",
                      ],
                      current.sources.map((r) => [
                        sourceName(r.label),
                        r.visitors,
                        r.entries ?? 0,
                        r.views,
                        percent(r.bounces ?? 0, r.visitors) ?? "",
                      ]),
                    ),
                  )
                }
              />
            }
          >
            <SortTable
              rows={current.sources}
              columns={sourceColumns}
              initialSort="visitors"
              rowKey={(r) => r.label}
              onPick={(r) => pickSource(r.label)}
            />
          </Card>
          <Card
            title="Campanhas"
            subtitle="Links com utm_campaign: anúncios, posts, e-mails e selos"
            action={
              <CsvButton
                onClick={() =>
                  downloadCsv(
                    `visitas-${siteId}-campanhas_${fileTag}.csv`,
                    toCsv(
                      ["Campanha · origem · mídia", "Chegadas", "Visitantes"],
                      current.campaigns.map((r) => [r.label, r.entries ?? 0, r.visitors]),
                    ),
                  )
                }
              />
            }
          >
            <SortTable
              rows={current.campaigns}
              columns={campaignColumns}
              initialSort="entries"
              rowKey={(r) => r.label}
              empty="Nenhum link de campanha usado no período."
            />
          </Card>
        </div>
      )}

      {current && tab === "audience" && (
        <div className="space-y-4">
          <Card
            title="Quando visitam"
            subtitle="Visitantes por dia da semana e hora (horário de Brasília)"
          >
            <HeatMap cells={current.heat} />
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Aparelhos">
              <RankedList
                rows={current.devices}
                metric="visitors"
                metricLabel="Visitantes"
                format={(l) => DEVICE_LABEL[l] ?? l}
                onPick={pickDevice}
                active={filters.device}
              />
            </Card>
            <Card title="Navegadores">
              <RankedList rows={current.browsers} metric="visitors" metricLabel="Visitantes" />
            </Card>
            <Card title="Sistemas">
              <RankedList rows={current.systems} metric="visitors" metricLabel="Visitantes" />
            </Card>
            <Card title="Cidades" subtitle="Local aproximado, pela rede de quem acessa">
              <RankedList rows={current.cities} metric="visitors" metricLabel="Visitantes" />
            </Card>
            <Card title="Países">
              <RankedList
                rows={current.countries}
                metric="visitors"
                metricLabel="Visitantes"
                format={countryName}
              />
            </Card>
          </div>
        </div>
      )}

      {tab === "recent" && (
        <Card
          title="Visitas das últimas 24 horas"
          subtitle="Cada cartão é um visitante e as páginas que ele viu, na ordem. Atualiza sozinho a cada 30 segundos"
        >
          {!journeys ? (
            <p className="text-sm text-slate-500">Carregando...</p>
          ) : !journeys.length ? (
            <p className="text-sm text-slate-500">Nenhuma visita nas últimas 24 horas.</p>
          ) : (
            <ul className="space-y-2">
              {journeys.map((j) => (
                <JourneyCard key={j.visitor} j={j} pageName={pageName} />
              ))}
            </ul>
          )}
        </Card>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        {siteId === "dojo"
          ? `Contagem própria do Dojo Manager, sem cookies e sem guardar IP: ${site.visitorRule}. Só conta quem mexe na página (toque, clique, tecla ou rolagem): robôs, buscadores e leitores de link das redes sociais ficam de fora. Navegador, sistema e cidade aparecem nas visitas a partir de 02/01/2027. O funil até o cadastro e a assinatura fica em Sistemas › Dojo Manager.`
          : `Contagem própria, sem cookies e sem guardar IP: ${site.visitorRule}. Só conta quem mexe na página (toque, clique, tecla ou rolagem): robôs, buscadores e leitores de link das redes sociais ficam de fora, e os navegadores onde alguém entrou neste Control Center também não contam. Ficam fora as áreas com login, o portal do cliente e o widget de suporte. Visitas com mais de 13 meses são apagadas.`}
      </p>
    </section>
  );
}
