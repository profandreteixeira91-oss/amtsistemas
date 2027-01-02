-- Visitas do site, relatório novo (/admin › Visitas, pedido do dono em 02/01/2027: mais fácil de navegar e com o site
-- inteiro). A coleta continua a mesma (site_track_visit); o catálogo das páginas contadas fica em src/lib/site-pages.ts.
--
-- site_visits_report_v2: período livre (de/até, no fuso de São Paulo; um dia só sai por hora), filtros que valem para o
-- relatório todo (páginas ou prefixos, origem e aparelho) e o período anterior de mesmo tamanho para comparar.
-- A "visita" é o visitante no dia (o código do visitante muda todo dia): a origem dela é a da primeira chegada do dia
-- e "saiu sem navegar" (rejeição) é a visita de uma página só. O relatório antigo (site_visits_report) fica para
-- leitura antiga.
-- Idempotente.

-- Nome da origem, a partir da campanha (utm_source) ou do site que mandou o visitante. Os nomes conhecidos são
-- agrupados ("instagram", "l.instagram.com" e "www.instagram.com" viram Instagram).
create or replace function public.site_visit_source(p_utm_source text, p_referrer_host text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
           when v is null then 'Direto'
           when v ~ '(^|\.)(chatgpt|openai|perplexity|claude|gemini|copilot)(\.|$)' then 'Assistentes de IA'
           when v ~ '(^|\.)google(\.|$)' then 'Google'
           when v ~ '(^|\.)bing(\.|$)' then 'Bing'
           when v ~ '(^|\.)(duckduckgo|yahoo|yandex|ecosia|brave)(\.|$)' then 'Outros buscadores'
           when v ~ '(^|\.)(instagram|ig)(\.|$)' then 'Instagram'
           when v ~ '(^|\.)(facebook|fb|meta)(\.|$)' then 'Facebook'
           when v ~ '(^|\.)(whatsapp|wa)(\.|$)' then 'WhatsApp'
           when v ~ '(^|\.)(linkedin|lnkd)(\.|$)' then 'LinkedIn'
           when v ~ '(^|\.)(youtube|youtu)(\.|$)' then 'YouTube'
           when v ~ '(^|\.)(tiktok)(\.|$)' then 'TikTok'
           when v ~ '(^|\.)(gmail|outlook|email|e-mail|mail)(\.|$)' then 'E-mail'
           else v
         end
  from (select nullif(coalesce(nullif(lower(trim(p_utm_source)), ''), lower(trim(p_referrer_host))), '') as v) s
$$;

create or replace function public.site_visits_report_v2(
  p_from date,
  p_to date,
  p_paths text[] default null,
  p_prefixes text[] default null,
  p_source text default null,
  p_device text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_to date := least(coalesce(p_to, v_today), v_today);
  v_from date := coalesce(p_from, v_to - 6);
  v_days integer;
  v_start timestamptz;
  v_end timestamptz;
  v_prev_start timestamptz;
  v_any_page boolean := coalesce(cardinality(p_paths), 0) = 0 and coalesce(cardinality(p_prefixes), 0) = 0;
  v_result jsonb;
begin
  if not public.is_control_center_admin((select auth.uid())) then
    raise exception 'Acesso restrito ao Control Center.' using errcode = '42501';
  end if;

  if v_from > v_to then
    v_from := v_to;
  end if;
  if v_to - v_from > 399 then
    v_from := v_to - 399;
  end if;
  v_days := v_to - v_from + 1;
  v_start := v_from::timestamp at time zone 'America/Sao_Paulo';
  v_end := (v_to + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_prev_start := (v_from - v_days)::timestamp at time zone 'America/Sao_Paulo';

  with raw as (
    select v.*, v.created_at at time zone 'America/Sao_Paulo' as local_at,
           (v.created_at at time zone 'America/Sao_Paulo')::date as day
    from public.site_visits v
    where v.created_at >= v_prev_start and v.created_at < v_end
  ),
  visit as (
    select visitor_hash, day,
           coalesce((array_agg(public.site_visit_source(utm_source, referrer_host) order by created_at)
                       filter (where entry))[1], 'Direto') as source,
           count(*) as pages
    from raw
    group by visitor_hash, day
  ),
  sel as (
    select r.*, vi.source, vi.pages as visit_pages, r.created_at >= v_start as is_cur
    from raw r
    join visit vi using (visitor_hash, day)
    where (p_source is null or vi.source = p_source)
      and (p_device is null or r.device = p_device)
      and (v_any_page
           or r.path = any(coalesce(p_paths, '{}'))
           or exists (select 1 from unnest(coalesce(p_prefixes, '{}')) pf where left(r.path, length(pf)) = pf))
  ),
  cur as (select * from sel where is_cur),
  prev as (select * from sel where not is_cur)
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'days', v_days,
    'today', v_today,
    'totals', (select jsonb_build_object(
                 'views', count(*), 'visitors', count(distinct visitor_hash),
                 'entries', count(*) filter (where entry),
                 'bounces', count(distinct visitor_hash) filter (where visit_pages = 1)) from cur),
    'previous', (select jsonb_build_object(
                   'views', count(*), 'visitors', count(distinct visitor_hash),
                   'entries', count(*) filter (where entry),
                   'bounces', count(distinct visitor_hash) filter (where visit_pages = 1)) from prev),
    'online', (select count(distinct visitor_hash) from public.site_visits where created_at > now() - interval '5 minutes'),
    'series', coalesce((select jsonb_agg(jsonb_build_object('t', t, 'views', views, 'visitors', visitors) order by t)
                        from (select case when v_days = 1 then date_trunc('hour', local_at) else date_trunc('day', local_at) end as t,
                                     count(*) as views, count(distinct visitor_hash) as visitors
                              from cur group by 1) s), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('label', path, 'views', views, 'visitors', visitors,
                                                           'entries', entries, 'bounces', bounces) order by views desc, path)
                       from (select path, count(*) as views, count(distinct visitor_hash) as visitors,
                                    count(*) filter (where entry) as entries,
                                    count(*) filter (where entry and visit_pages = 1) as bounces
                             from cur group by path order by 2 desc, 1 limit 300) s), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('label', source, 'views', views, 'visitors', visitors,
                                                             'entries', entries, 'bounces', bounces) order by visitors desc, source)
                         from (select source, count(*) as views, count(distinct visitor_hash) as visitors,
                                      count(*) filter (where entry) as entries,
                                      count(distinct visitor_hash) filter (where visit_pages = 1) as bounces
                               from cur group by source order by 3 desc, 1 limit 50) s), '[]'::jsonb),
    'campaigns', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'views', entries, 'visitors', visitors,
                                                               'entries', entries, 'bounces', bounces) order by entries desc, label)
                           from (select concat_ws(' · ', utm_campaign, utm_source, utm_medium) as label,
                                        count(*) as entries, count(distinct visitor_hash) as visitors,
                                        count(*) filter (where visit_pages = 1) as bounces
                                 from cur where entry and utm_campaign is not null group by 1 order by 2 desc, 1 limit 50) s), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('label', device, 'views', views, 'visitors', visitors) order by visitors desc, device)
                         from (select device, count(*) as views, count(distinct visitor_hash) as visitors from cur group by device) s), '[]'::jsonb),
    'browsers', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'views', views, 'visitors', visitors) order by visitors desc, label)
                          from (select coalesce(browser, 'Outro') as label, count(*) as views, count(distinct visitor_hash) as visitors
                                from cur group by 1 order by 3 desc, 1 limit 12) s), '[]'::jsonb),
    'systems', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'views', views, 'visitors', visitors) order by visitors desc, label)
                         from (select coalesce(os, 'Outro') as label, count(*) as views, count(distinct visitor_hash) as visitors
                               from cur group by 1 order by 3 desc, 1 limit 12) s), '[]'::jsonb),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'views', views, 'visitors', visitors) order by visitors desc, label)
                           from (select coalesce(country, '??') as label, count(*) as views, count(distinct visitor_hash) as visitors
                                 from cur group by 1 order by 3 desc, 1 limit 20) s), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'views', views, 'visitors', visitors) order by visitors desc, label)
                        from (select concat_ws(' · ', city, region) as label, count(*) as views, count(distinct visitor_hash) as visitors
                              from cur where city is not null group by 1 order by 3 desc, 1 limit 20) s), '[]'::jsonb),
    'heat', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'hour', hour, 'views', views, 'visitors', visitors))
                      from (select extract(isodow from local_at)::int as dow, extract(hour from local_at)::int as hour,
                                   count(*) as views, count(distinct visitor_hash) as visitors
                            from cur group by 1, 2) s), '[]'::jsonb)
  ) into v_result
  from (select 1) one;

  return v_result;
end $$;
revoke all on function public.site_visits_report_v2(date, date, text[], text[], text, text) from public, anon;
grant execute on function public.site_visits_report_v2(date, date, text[], text[], text, text) to authenticated;
