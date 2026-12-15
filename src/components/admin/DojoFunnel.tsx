import { useMemo, useState } from "react";

// Funil de vendas do AMT Dojo Manager (Sistemas › Dojo Manager): visitas do site -> início do cadastro -> contas
// criadas -> ativadas -> pagantes, por período e por origem. Dados agregados pela Edge Function platform-overview
// (função platform_dojo_funnel no banco do Dojo): sem IP nem identificação de quem visitou, e sem contar quem tem
// sessão aberta no sistema (donos, equipe, alunos e a própria AMT).

export type FunnelAccount = {
  owner_id: string;
  name: string;
  created_at: string;
  group: string;
  students: number;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  landing_path: string | null;
};
export type DojoFunnelReport = {
  since: string;
  days: number;
  visits: Array<{ day: string; source: string; sessions: number }>;
  pageviews: number;
  campaigns: Array<{
    source: string;
    medium: string | null;
    campaign: string | null;
    sessions: number;
  }>;
  pages: Array<{ path: string; views: number; entries: number }>;
  devices: Record<string, number>;
  signup_starts: Array<{ day: string; count: number }>;
  accounts: FunnelAccount[];
};

/** Contas com pelo menos este número de alunos cadastrados contam como "ativadas" (usaram o sistema de verdade). */
const ACTIVATION_STUDENTS = 5;
/** Primeiro dia com medição de visitas e de origem dos cadastros. */
const TRACKING_STARTED = "2026-12-06";

const PERIODS = [7, 30, 90] as const;

const SOURCE_LABEL: Record<string, string> = {
  direto: "Direto (digitou o endereço, app ou link sem origem)",
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  bing: "Bing",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  b2bstack: "B2B Stack",
  capterra: "Capterra",
  getapp: "GetApp",
  softwareadvice: "Software Advice",
  g2: "G2",
  startupbase: "StartupBase",
  producthunt: "Product Hunt",
  reclameaqui: "Reclame Aqui",
};
const sourceLabel = (source: string | null) =>
  source === null ? "Sem dado (antes da medição)" : (SOURCE_LABEL[source] ?? source);

const PAGE_LABEL: Record<string, string> = {
  "/dojo": "Página inicial",
  "/dojo/planos": "Planos e preços",
  "/dojo/auth": "Cadastro / entrar",
  "/dojo/demonstracao": "Demonstração aberta",
  "/dojo/termos": "Termos de uso",
  "/dojo/privacidade": "Política de privacidade",
  "/ferramentas/calculadora-ticket-medio": "Calculadora de ticket médio",
};

const GROUP_LABEL: Record<string, string> = {
  pagante: "Pagante",
  liberado: "Liberado",
  teste: "Em teste",
  teste_vencido: "Teste vencido",
  pendente: "Pendente",
  cancelado: "Cancelado",
  sem_assinatura: "Sem assinatura",
};

const percent = (part: number, whole: number) =>
  whole > 0
    ? `${((part / whole) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
    : "—";
const brDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const shortDate = (day: string) => {
  const [, m, d] = day.split("-");
  return `${d}/${m}`;
};

/** Primeiro dia (AAAA-MM-DD, horário de Brasília) dos últimos `days` dias, contando hoje. */
function startDay(days: number) {
  return brDay(new Date(Date.now() - (days - 1) * 86400000).toISOString());
}

export function DojoFunnelSection({ funnel }: { funnel: DojoFunnelReport | null | undefined }) {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);

  const data = useMemo(() => {
    if (!funnel) return null;
    const from = startDay(days);
    const visits = funnel.visits.filter((row) => row.day >= from);
    const accounts = funnel.accounts.filter((account) => brDay(account.created_at) >= from);
    const starts = funnel.signup_starts
      .filter((row) => row.day >= from)
      .reduce((sum, row) => sum + row.count, 0);
    const sessions = visits.reduce((sum, row) => sum + row.sessions, 0);
    const activated = accounts.filter((account) => account.students >= ACTIVATION_STUDENTS);
    const paying = accounts.filter((account) => account.group === "pagante");

    const bySource = new Map<
      string,
      { source: string | null; sessions: number; accounts: number; paying: number }
    >();
    const row = (source: string | null) => {
      const key = source ?? "__sem_dado__";
      if (!bySource.has(key)) bySource.set(key, { source, sessions: 0, accounts: 0, paying: 0 });
      return bySource.get(key)!;
    };
    visits.forEach((visit) => {
      row(visit.source).sessions += visit.sessions;
    });
    accounts.forEach((account) => {
      const item = row(account.source);
      item.accounts += 1;
      if (account.group === "pagante") item.paying += 1;
    });

    const perDay = new Map<string, number>();
    visits.forEach((visit) => perDay.set(visit.day, (perDay.get(visit.day) ?? 0) + visit.sessions));
    const series: Array<{ day: string; sessions: number }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const day = brDay(new Date(Date.now() - i * 86400000).toISOString());
      series.push({ day, sessions: perDay.get(day) ?? 0 });
    }

    return {
      sessions,
      starts,
      accounts,
      activated: activated.length,
      paying: paying.length,
      series,
      sources: [...bySource.values()].sort(
        (a, b) => b.sessions - a.sessions || b.accounts - a.accounts,
      ),
    };
  }, [funnel, days]);

  if (funnel === undefined) return null;

  const steps: Array<[string, number, string]> = data
    ? [
        ["Visitas ao site", data.sessions, "Sessões nas páginas públicas"],
        ["Começaram o cadastro", data.starts, `${percent(data.starts, data.sessions)} das visitas`],
        [
          "Contas criadas",
          data.accounts.length,
          `${percent(data.accounts.length, data.starts)} de quem começou`,
        ],
        [
          "Ativadas",
          data.activated,
          `${ACTIVATION_STUDENTS}+ alunos · ${percent(data.activated, data.accounts.length)} das contas`,
        ],
        ["Pagantes", data.paying, `${percent(data.paying, data.accounts.length)} das contas`],
      ]
    : [];
  const peak = data ? Math.max(1, ...data.series.map((item) => item.sessions)) : 1;
  const measuringSince = shortDate(TRACKING_STARTED);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-950">Funil de vendas</h3>
          <p className="mt-1 text-sm text-slate-500">
            Do site ao pagamento, por origem. Não conta quem tem sessão aberta no sistema. Medição
            desde {measuringSince}/{TRACKING_STARTED.slice(0, 4)}.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setDays(period)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${days === period ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
            >
              {period} dias
            </button>
          ))}
        </div>
      </div>

      {!funnel || !data ? (
        <p className="mt-5 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
          Funil indisponível agora: a função do banco não respondeu. Tente atualizar.
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {steps.map(([label, value, detail], index) => (
              <div
                key={label}
                className="relative rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <p className="text-xs font-medium text-slate-500">
                  {index + 1}. {label}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
                  {value.toLocaleString("pt-BR")}
                </p>
                <p className="mt-1 text-[11px] leading-4 text-slate-400">{detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Visitas por dia
            </p>
            <div
              className="mt-2 flex h-24 items-end gap-[2px]"
              role="img"
              aria-label={`Visitas por dia nos últimos ${days} dias`}
            >
              {data.series.map((item) => (
                <div
                  key={item.day}
                  title={`${shortDate(item.day)}: ${item.sessions} visita${item.sessions === 1 ? "" : "s"}`}
                  className="flex-1 rounded-t bg-blue-500/80 hover:bg-blue-600"
                  style={{
                    height: `${Math.max(item.sessions ? 6 : 2, (item.sessions / peak) * 100)}%`,
                    opacity: item.sessions ? 1 : 0.25,
                  }}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>{shortDate(data.series[0].day)}</span>
              <span>hoje</span>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Por origem</p>
            {data.sources.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                Nenhuma visita nem conta nova no período.
              </p>
            ) : (
              <table className="mt-2 w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">Origem</th>
                    <th className="py-2 text-right font-medium">Visitas</th>
                    <th className="py-2 text-right font-medium">Contas</th>
                    <th className="py-2 text-right font-medium">Pagantes</th>
                    <th className="py-2 text-right font-medium">Visita → conta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sources.map((item) => (
                    <tr key={item.source ?? "__sem_dado__"}>
                      <td className="py-2 text-slate-950">{sourceLabel(item.source)}</td>
                      <td className="py-2 text-right text-slate-700">{item.sessions}</td>
                      <td className="py-2 text-right text-slate-700">{item.accounts}</td>
                      <td className="py-2 text-right text-slate-700">{item.paying}</td>
                      <td className="py-2 text-right text-slate-500">
                        {item.source === null ? "—" : percent(item.accounts, item.sessions)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Campanhas com UTM · {funnel.days} dias
              </p>
              {funnel.campaigns.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                  Nenhuma visita com UTM ainda. Use os links do kit de divulgação.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100">
                  {funnel.campaigns.map((item) => (
                    <div
                      key={`${item.source}|${item.medium}|${item.campaign}`}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-slate-950">{sourceLabel(item.source)}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[item.medium, item.campaign].filter(Boolean).join(" · ") ||
                            "sem meio/campanha"}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium text-slate-950">{item.sessions}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Páginas mais vistas · {funnel.days} dias
              </p>
              {funnel.pages.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                  Nenhuma página vista ainda.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100">
                  {funnel.pages.map((page) => (
                    <div
                      key={page.path}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-slate-950">
                          {PAGE_LABEL[page.path] ?? page.path}
                        </p>
                        <p className="text-xs text-slate-500">
                          {page.entries} entrada{page.entries === 1 ? "" : "s"} pelo site nesta
                          página
                        </p>
                      </div>
                      <span className="shrink-0 font-medium text-slate-950">{page.views}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Contas criadas no período
            </p>
            {data.accounts.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                Nenhuma conta nova no período.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {[...data.accounts].reverse().map((account) => (
                  <div
                    key={account.owner_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-950">{account.name}</p>
                      <p className="text-xs text-slate-500">
                        {shortDate(brDay(account.created_at))} · {sourceLabel(account.source)}
                        {account.campaign ? ` · ${account.campaign}` : ""}
                        {account.landing_path
                          ? ` · entrou por ${PAGE_LABEL[account.landing_path] ?? account.landing_path}`
                          : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-500">
                      {GROUP_LABEL[account.group] ?? account.group} · {account.students} aluno
                      {account.students === 1 ? "" : "s"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
