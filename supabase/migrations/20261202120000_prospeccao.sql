-- Prospecção ativa do Control Center (/admin › Prospecção).
--
-- Empresas encontradas no Google Maps (Edge Function prospeccao, chave própria do Google Places), com foco em quem
-- não tem site próprio, e o primeiro contato automático por WhatsApp (instância do suporte na Evolution) e por e-mail
-- (conta do Gmail por SMTP). Quem responde vira lead no funil (manager_leads, origem 'prospeccao').
--
-- - prospeccao_buscas: cada busca feita no painel (termo, cidades, contadores).
-- - prospeccao_empresas: as empresas encontradas, uma por lugar do Google (google_place_id).
-- - prospeccao_envios: o primeiro contato, no máximo um por canal e empresa (fila → enviado/erro/cancelado).
-- - prospeccao_optout: quem pediu para não ser contatado (SAIR no WhatsApp ou link do e-mail). Nunca recebe de novo.
-- - prospeccao_config: liga/desliga, limites diários, horário, intervalos e modelos das mensagens (uma linha só).
--
-- Admins do Control Center leem e ajustam (descartar, e-mail, status, configuração); buscas e envios são da função
-- (service_role). A cada 5 minutos o pg_cron chama a função com o segredo 'admin_push_secret' do Vault.
-- Idempotente.

create table if not exists public.prospeccao_buscas (
  id uuid primary key default gen_random_uuid(),
  termo text not null,
  cidades text[] not null default '{}',
  sistema_id uuid references public.manager_sistemas(id) on delete set null,
  somente_sem_site boolean not null default true,
  status text not null default 'processando' check (status in ('processando', 'concluida', 'erro')),
  encontradas integer not null default 0,
  novas integer not null default 0,
  com_site integer not null default 0,
  duplicadas integer not null default 0,
  sem_telefone integer not null default 0,
  erro text,
  criado_por uuid,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.prospeccao_empresas (
  id uuid primary key default gen_random_uuid(),
  busca_id uuid references public.prospeccao_buscas(id) on delete set null,
  sistema_id uuid references public.manager_sistemas(id) on delete set null,
  google_place_id text not null unique,
  nome text not null,
  categoria text,
  endereco text,
  cidade text,
  uf text,
  telefone text,
  whatsapp text,
  email text,
  website text,
  rede_social text,
  tem_site boolean not null default false,
  google_maps_url text,
  avaliacao numeric(3, 2),
  total_avaliacoes integer,
  status text not null default 'nova'
    check (status in ('nova', 'na_fila', 'contatada', 'respondeu', 'descartada', 'optout')),
  lead_id uuid references public.manager_leads(id) on delete set null,
  respondeu_em timestamptz,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists prospeccao_empresas_status_idx on public.prospeccao_empresas (status, created_at desc);
create index if not exists prospeccao_empresas_whatsapp_idx on public.prospeccao_empresas (whatsapp);
create index if not exists prospeccao_empresas_busca_idx on public.prospeccao_empresas (busca_id);

create table if not exists public.prospeccao_envios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.prospeccao_empresas(id) on delete cascade,
  canal text not null check (canal in ('whatsapp', 'email')),
  status text not null default 'fila' check (status in ('fila', 'enviado', 'erro', 'cancelado')),
  destino text,
  assunto text,
  mensagem text,
  erro text,
  message_id text,
  remote_jid text,
  verificado_em timestamptz,
  criado_por uuid,
  created_at timestamptz not null default now(),
  enviado_em timestamptz,
  unique (empresa_id, canal)
);
create index if not exists prospeccao_envios_fila_idx on public.prospeccao_envios (canal, status, created_at);
create index if not exists prospeccao_envios_enviado_idx on public.prospeccao_envios (canal, enviado_em desc);

create table if not exists public.prospeccao_optout (
  id uuid primary key default gen_random_uuid(),
  canal text not null check (canal in ('whatsapp', 'email')),
  destino text not null,
  motivo text,
  created_at timestamptz not null default now(),
  unique (canal, destino)
);

create table if not exists public.prospeccao_config (
  id integer primary key default 1 check (id = 1),
  whatsapp_ativo boolean not null default false,
  email_ativo boolean not null default false,
  limite_whatsapp_dia integer not null default 20 check (limite_whatsapp_dia between 0 and 200),
  limite_email_dia integer not null default 40 check (limite_email_dia between 0 and 400),
  intervalo_whatsapp_min integer not null default 8 check (intervalo_whatsapp_min between 3 and 240),
  intervalo_email_min integer not null default 4 check (intervalo_email_min between 1 and 240),
  hora_inicio integer not null default 9 check (hora_inicio between 0 and 23),
  hora_fim integer not null default 18 check (hora_fim between 1 and 24),
  dias_semana integer[] not null default '{1,2,3,4,5}',
  remetente_nome text not null default 'AMT Sistemas',
  modelo_whatsapp text not null default
    'Olá! Tudo bem? Aqui é da *AMT Sistemas*.' || E'\n\n' ||
    'Encontrei a *{empresa}* no Google Maps aqui em {cidade} e vi que vocês ainda não têm um site próprio.' || E'\n\n' ||
    'A gente cria site e sistema de gestão para negócios como o de vocês, com teste grátis e sem compromisso. Posso te mandar alguns exemplos?' || E'\n\n' ||
    '_Se não quiser receber nosso contato, responda SAIR._',
  assunto_email text not null default '{empresa}: site e sistema de gestão',
  modelo_email text not null default
    'Olá, equipe da {empresa}!' || E'\n\n' ||
    'Aqui é da AMT Sistemas. Encontramos vocês no Google Maps, em {cidade}, e notamos que ainda não têm um site próprio.' || E'\n\n' ||
    'Criamos sites e sistemas de gestão para negócios como o de vocês: agenda, cadastro de clientes, financeiro e página na internet, tudo em um lugar só. Dá para testar grátis, sem compromisso.' || E'\n\n' ||
    'Se fizer sentido, é só responder este e-mail que eu mostro alguns exemplos.' || E'\n\n' ||
    'Abraço,' || E'\n' || 'AMT Sistemas' || E'\n' || 'https://amtsistemas.com.br',
  proximo_whatsapp_em timestamptz,
  proximo_email_em timestamptz,
  ultima_execucao timestamptz,
  ultimo_resultado jsonb,
  updated_at timestamptz not null default now()
);
insert into public.prospeccao_config (id) values (1) on conflict (id) do nothing;

-- updated_at
create or replace function public.prospeccao_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists prospeccao_empresas_touch on public.prospeccao_empresas;
create trigger prospeccao_empresas_touch before update on public.prospeccao_empresas
  for each row execute function public.prospeccao_touch();
drop trigger if exists prospeccao_config_touch on public.prospeccao_config;
create trigger prospeccao_config_touch before update on public.prospeccao_config
  for each row execute function public.prospeccao_touch();

-- Acesso: admins ativos do Control Center. A função usa service_role.
alter table public.prospeccao_buscas enable row level security;
alter table public.prospeccao_empresas enable row level security;
alter table public.prospeccao_envios enable row level security;
alter table public.prospeccao_optout enable row level security;
alter table public.prospeccao_config enable row level security;

grant select on public.prospeccao_buscas, public.prospeccao_envios, public.prospeccao_optout to authenticated;
grant select, update on public.prospeccao_empresas, public.prospeccao_config to authenticated;
grant update (status) on public.prospeccao_envios to authenticated;
grant all on public.prospeccao_buscas, public.prospeccao_empresas, public.prospeccao_envios, public.prospeccao_optout, public.prospeccao_config to service_role;

drop policy if exists "control center admins read buscas" on public.prospeccao_buscas;
create policy "control center admins read buscas" on public.prospeccao_buscas
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));

drop policy if exists "control center admins read empresas" on public.prospeccao_empresas;
create policy "control center admins read empresas" on public.prospeccao_empresas
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));
drop policy if exists "control center admins update empresas" on public.prospeccao_empresas;
create policy "control center admins update empresas" on public.prospeccao_empresas
  for update to authenticated
  using (public.is_control_center_admin((select auth.uid())))
  with check (public.is_control_center_admin((select auth.uid())));

drop policy if exists "control center admins read envios" on public.prospeccao_envios;
create policy "control center admins read envios" on public.prospeccao_envios
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));
-- Pelo painel só dá para cancelar o que ainda está na fila.
drop policy if exists "control center admins cancel envios" on public.prospeccao_envios;
create policy "control center admins cancel envios" on public.prospeccao_envios
  for update to authenticated
  using (public.is_control_center_admin((select auth.uid())) and status = 'fila')
  with check (public.is_control_center_admin((select auth.uid())) and status = 'cancelado');

drop policy if exists "control center admins read optout" on public.prospeccao_optout;
create policy "control center admins read optout" on public.prospeccao_optout
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));

drop policy if exists "control center admins read config" on public.prospeccao_config;
create policy "control center admins read config" on public.prospeccao_config
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));
drop policy if exists "control center admins update config" on public.prospeccao_config;
create policy "control center admins update config" on public.prospeccao_config
  for update to authenticated
  using (public.is_control_center_admin((select auth.uid())))
  with check (public.is_control_center_admin((select auth.uid())));

-- Alerta de lead novo: rótulo das origens da prospecção e do assistente do WhatsApp.
create or replace function public.manager_leads_notify_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_notify(
    'Novo lead · ' || case new.origem
      when 'site-contato' then 'formulário do site'
      when 'chat-site' then 'chat do site'
      when 'teste-gratis-amt-optione' then 'teste grátis OptiOne'
      when 'manual' then 'cadastro manual'
      when 'bot-whatsapp' then 'assistente do WhatsApp'
      when 'prospeccao' then 'respondeu à prospecção'
      else coalesce(new.origem, 'sem origem') end,
    coalesce(nullif(new.empresa, ''), new.nome) || coalesce(' · ' || left(new.observacoes, 120), ''),
    '/admin/leads?lead=' || new.id,
    'lead-' || new.id
  );
  return null;
end $$;

-- Cron: a cada 5 minutos a função processa a fila (respeitando liga/desliga, horário, limites e intervalos) e
-- confere respostas no WhatsApp.
create or replace function public.prospeccao_tick()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'admin_push_secret' limit 1;
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://yqxmxevphdumyuwlvppg.supabase.co/functions/v1/prospeccao',
    headers := jsonb_build_object('content-type', 'application/json', 'x-admin-push-secret', v_secret),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 120000
  );
end $$;
revoke all on function public.prospeccao_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'prospeccao-every-5-minutes';
select cron.schedule('prospeccao-every-5-minutes', '*/5 * * * *', $$ select public.prospeccao_tick() $$);
