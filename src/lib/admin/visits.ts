import { amtSupabase } from "@/integrations/amt-supabase/client";
import { DOJO_OVERVIEW_URL, type VisitSite } from "@/lib/admin/visit-sites";

// Visitas do site (/admin › Visitas): relatório agregado do período, com filtros, e as visitas das últimas 24 horas,
// de cada site de visit-sites.ts. AMT Sistemas: função site_visits_report_v2 e tabela site_visits deste projeto
// (coleta em src/components/site/VisitTracker.tsx, páginas em src/lib/site-pages.ts). Dojo Manager: Edge Function
// platform-overview do Dojo (ações visits_report e visits_recent), com os mesmos campos.

export type VisitRow = {
  label: string;
  views: number;
  visitors: number;
  entries?: number;
  bounces?: number;
};
export type VisitTotals = { views: number; visitors: number; entries: number; bounces: number };
export type VisitPoint = { t: string; views: number; visitors: number };
export type HeatCell = { dow: number; hour: number; views: number; visitors: number };

export type VisitsReport = {
  from: string;
  to: string;
  days: number;
  today: string;
  totals: VisitTotals;
  previous: VisitTotals;
  online: number;
  series: VisitPoint[];
  pages: VisitRow[];
  sources: VisitRow[];
  campaigns: VisitRow[];
  devices: VisitRow[];
  browsers: VisitRow[];
  systems: VisitRow[];
  countries: VisitRow[];
  cities: VisitRow[];
  heat: HeatCell[];
};

export type DeviceKind = "mobile" | "tablet" | "desktop";

/** Filtros que valem para o relatório todo. */
export type VisitFilters = {
  page?: string;
  area?: string;
  source?: string;
  device?: DeviceKind;
};

export type RecentVisit = {
  id: number;
  created_at: string;
  path: string;
  entry: boolean;
  referrer_host?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign: string | null;
  /** Origem já nomeada pelo banco (Dojo); sem ela, vem da campanha ou do site de onde veio. */
  origin?: string | null;
  device: DeviceKind;
  browser: string | null;
  os: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  visitor_hash: string;
};

export const TIME_ZONE = "America/Sao_Paulo";

/** Chama a Edge Function do Dojo com a sessão do Control Center. */
async function dojoAction<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await amtSupabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entre novamente.");
  const response = await fetch(DOJO_OVERVIEW_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => null)) as T | null;
  if (!response.ok || !result)
    throw new Error("Não foi possível carregar as visitas do Dojo Manager.");
  return result;
}

export async function loadVisitsReport(
  site: VisitSite,
  from: string,
  to: string,
  filters: VisitFilters,
): Promise<VisitsReport> {
  const area = filters.area ? site.areaFilter(filters.area) : null;
  const args = {
    from,
    to,
    paths: filters.page ? [filters.page] : area?.paths.length ? area.paths : null,
    prefixes: filters.page ? null : area?.prefixes.length ? area.prefixes : null,
    source: filters.source ?? null,
    device: filters.device ?? null,
  };
  let report: VisitsReport | null;
  if (site.id === "dojo") {
    report = await dojoAction<VisitsReport>({ action: "visits_report", ...args });
  } else {
    const { data, error } = await amtSupabase.rpc("site_visits_report_v2", {
      p_from: args.from,
      p_to: args.to,
      p_paths: args.paths,
      p_prefixes: args.prefixes,
      p_source: args.source,
      p_device: args.device,
    });
    report = error ? null : (data as VisitsReport | null);
  }
  if (!report || !Array.isArray(report.series) || !report.totals)
    throw new Error("Não foi possível carregar as visitas.");
  return report;
}

/** Páginas vistas nas últimas 24 horas (as visitas recentes, agrupadas por visitante). */
export async function loadRecentVisits(site: VisitSite): Promise<RecentVisit[]> {
  if (site.id === "dojo") {
    const result = await dojoAction<{ visits?: RecentVisit[] }>({ action: "visits_recent" });
    return result.visits ?? [];
  }
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await amtSupabase
    .from("site_visits")
    .select(
      "id, created_at, path, entry, referrer_host, utm_source, utm_medium, utm_campaign, device, browser, os, country, region, city, visitor_hash",
    )
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error("Não foi possível carregar as últimas visitas.");
  return (data ?? []) as RecentVisit[];
}

/** Uma visita: o visitante e as páginas que ele viu, na ordem. */
export type Journey = {
  visitor: string;
  first: string;
  last: string;
  origin: string;
  campaign: string | null;
  device: DeviceKind;
  browser: string | null;
  os: string | null;
  place: string;
  pages: Array<{ path: string; at: string }>;
};

/** Junta as páginas por visitante (o código muda todo dia, então cada grupo é a visita do dia). */
export function groupJourneys(rows: RecentVisit[], site: VisitSite, limit = 40): Journey[] {
  const map = new Map<string, RecentVisit[]>();
  for (const row of rows) {
    const list = map.get(row.visitor_hash);
    if (list) list.push(row);
    else map.set(row.visitor_hash, [row]);
  }
  const journeys: Journey[] = [];
  for (const [visitor, list] of map) {
    const ordered = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const entry = ordered.find((v) => v.entry);
    const first = entry ?? ordered[0];
    journeys.push({
      visitor,
      first: ordered[0].created_at,
      last: ordered[ordered.length - 1].created_at,
      origin: !entry
        ? "Direto"
        : entry.origin != null
          ? site.sourceLabel(entry.origin)
          : originName(entry.utm_source ?? null, entry.referrer_host ?? null),
      campaign: entry?.utm_campaign ?? null,
      device: first.device,
      browser: first.browser,
      os: first.os,
      place: [first.city, first.region].filter(Boolean).join(" · ") || countryName(first.country),
      pages: ordered.map((v) => ({ path: v.path, at: v.created_at })),
    });
  }
  return journeys.sort((a, b) => b.last.localeCompare(a.last)).slice(0, limit);
}

const ORIGINS: Array<[RegExp, string]> = [
  [/(^|\.)(chatgpt|openai|perplexity|claude|gemini|copilot)(\.|$)/, "Assistentes de IA"],
  [/(^|\.)google(\.|$)/, "Google"],
  [/(^|\.)bing(\.|$)/, "Bing"],
  [/(^|\.)(duckduckgo|yahoo|yandex|ecosia|brave)(\.|$)/, "Outros buscadores"],
  [/(^|\.)(instagram|ig)(\.|$)/, "Instagram"],
  [/(^|\.)(facebook|fb|meta)(\.|$)/, "Facebook"],
  [/(^|\.)(whatsapp|wa)(\.|$)/, "WhatsApp"],
  [/(^|\.)(linkedin|lnkd)(\.|$)/, "LinkedIn"],
  [/(^|\.)(youtube|youtu)(\.|$)/, "YouTube"],
  [/(^|\.)(tiktok)(\.|$)/, "TikTok"],
  [/(^|\.)(gmail|outlook|email|e-mail|mail)(\.|$)/, "E-mail"],
];

/** Nome da origem, igual ao do banco (site_visit_source): campanha ou, sem ela, o site de onde veio. */
export function originName(utmSource: string | null, referrerHost: string | null): string {
  const v = utmSource?.trim().toLowerCase() || referrerHost?.trim().toLowerCase() || "";
  if (!v) return "Direto";
  return ORIGINS.find(([re]) => re.test(v))?.[1] ?? v;
}

export const DEVICE_LABEL: Record<string, string> = {
  mobile: "Celular",
  tablet: "Tablet",
  desktop: "Computador",
};

let regionNames: Intl.DisplayNames | null = null;
export function countryName(code: string | null): string {
  if (!code || code === "??" || code === "XX" || code === "T1") return "Desconhecido";
  try {
    regionNames ??= new Intl.DisplayNames(["pt-BR"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Data/hora no fuso de São Paulo em partes ("2026-11-20", "14"). */
function spParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: get("hour") };
}

/** Hoje no fuso de São Paulo ("2027-01-02"). */
export function todaySP(now = new Date()): string {
  return spParts(now).day;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Quantidade de dias de um período, contando os dois extremos. */
export function daysBetween(from: string, to: string): number {
  const ms = new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime();
  return Math.round(ms / 86400000) + 1;
}

/** "02/01/2027" (ou com outras partes). */
export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
    ...opts,
  });
}

export type ChartBucket = {
  key: string;
  label: string;
  tooltip: string;
  views: number;
  visitors: number;
};

/** Série completa do período (dias ou horas sem visita entram com zero). Um dia só sai por hora. */
export function fillSeries(report: VisitsReport, now = new Date()): ChartBucket[] {
  const hourly = report.days === 1;
  const byKey = new Map(report.series.map((p) => [p.t.slice(0, hourly ? 13 : 10), p]));
  const buckets: ChartBucket[] = [];
  if (hourly) {
    const isToday = report.from === report.today;
    const lastHour = isToday ? Number(spParts(now).hour) : 23;
    const dayName = isToday ? "Hoje" : formatDay(report.from);
    for (let h = 0; h <= lastHour; h++) {
      const hh = String(h).padStart(2, "0");
      const p = byKey.get(`${report.from}T${hh}`);
      buckets.push({
        key: hh,
        label: `${hh}h`,
        tooltip: `${dayName}, ${hh}h–${hh}h59`,
        views: p?.views ?? 0,
        visitors: p?.visitors ?? 0,
      });
    }
    return buckets;
  }
  for (let i = 0; i < report.days; i++) {
    const day = addDays(report.from, i);
    const p = byKey.get(day);
    buckets.push({
      key: day,
      label: formatDay(day, { year: undefined }),
      tooltip: new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        timeZone: "UTC",
      }),
      views: p?.views ?? 0,
      visitors: p?.visitors ?? 0,
    });
  }
  return buckets;
}

/** Variação contra o período anterior (null quando não há base de comparação). */
export function change(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Porcentagem inteira (null sem base). */
export function percent(part: number, total: number): number | null {
  return total ? Math.round((part / total) * 100) : null;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString("pt-BR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

/** Tabela em CSV (separador ";", que o Excel em português abre direto). */
export function toCsv(header: string[], rows: Array<Array<string | number>>): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

export function downloadCsv(name: string, csv: string) {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
