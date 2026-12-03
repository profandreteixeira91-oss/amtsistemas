-- Inteligência comercial na prospecção (/admin › Prospecção).
--
-- Cada empresa ganha uma análise comercial feita pela IA (Edge Function prospeccao, ação "analisar", OpenAI) sobre os
-- fatos coletados (fonte do mapa/lista e leitura do site, quando existe): classificação da oportunidade (alta, média,
-- baixa), até duas oportunidades com o serviço da AMT recomendado, e as mensagens personalizadas (e-mail, WhatsApp e
-- follow-ups de 48 h e 5 dias), editáveis no painel.
--
-- - prospeccao_empresas: oportunidade, analise (jsonb), mensagens (jsonb), origem_dados, datas de contato e os
--   status 'interessado' e 'sem_interesse'.
-- - prospeccao_envios: etapa (0 = primeiro contato, 1 = follow-up 48 h, 2 = follow-up 5 dias); um envio por
--   empresa, canal e etapa.
-- - prospeccao_interacoes: histórico de cada empresa (análises, contatos, respostas, interesse, descadastro).
-- - prospeccao_config: follow-up automático (desligado), exigir mensagem personalizada (ligado) e a finalidade do
--   contato exibida no painel (LGPD).
-- Idempotente.

alter table public.prospeccao_empresas
  add column if not exists oportunidade text check (oportunidade in ('alta', 'media', 'baixa')),
  add column if not exists analise jsonb,
  add column if not exists mensagens jsonb,
  add column if not exists analisado_em timestamptz,
  add column if not exists mensagens_editadas_em timestamptz,
  add column if not exists origem_dados text,
  add column if not exists primeiro_contato_em timestamptz,
  add column if not exists ultimo_contato_em timestamptz;

alter table public.prospeccao_empresas drop constraint if exists prospeccao_empresas_status_check;
alter table public.prospeccao_empresas add constraint prospeccao_empresas_status_check
  check (status in ('nova', 'na_fila', 'contatada', 'respondeu', 'interessado', 'sem_interesse', 'descartada', 'optout'));

create index if not exists prospeccao_empresas_oportunidade_idx on public.prospeccao_empresas (oportunidade);

-- Origem dos dados das empresas que já existem.
update public.prospeccao_empresas e
set origem_dados = case
    when e.google_place_id like 'osm:%' then 'OpenStreetMap'
    when e.google_place_id like 'lista:%' then coalesce('Lista importada · ' || nullif(regexp_replace(b.termo, '^\[Importação\]\s*', ''), ''), 'Lista importada')
    else 'Google Maps'
  end
from public.prospeccao_buscas b
where e.origem_dados is null and b.id = e.busca_id;
update public.prospeccao_empresas set origem_dados = 'Google Maps' where origem_dados is null and google_place_id not like 'osm:%' and google_place_id not like 'lista:%';
update public.prospeccao_empresas set origem_dados = 'OpenStreetMap' where origem_dados is null and google_place_id like 'osm:%';
update public.prospeccao_empresas set origem_dados = 'Lista importada' where origem_dados is null and google_place_id like 'lista:%';

-- Envios por etapa (primeiro contato e follow-ups).
alter table public.prospeccao_envios add column if not exists etapa smallint not null default 0 check (etapa between 0 and 2);
alter table public.prospeccao_envios drop constraint if exists prospeccao_envios_empresa_id_canal_key;
alter table public.prospeccao_envios drop constraint if exists prospeccao_envios_empresa_canal_etapa_key;
alter table public.prospeccao_envios add constraint prospeccao_envios_empresa_canal_etapa_key unique (empresa_id, canal, etapa);

-- Primeiro/último contato das empresas que já receberam envio.
update public.prospeccao_empresas e
set primeiro_contato_em = coalesce(e.primeiro_contato_em, s.primeiro), ultimo_contato_em = coalesce(e.ultimo_contato_em, s.ultimo)
from (select empresa_id, min(enviado_em) primeiro, max(enviado_em) ultimo from public.prospeccao_envios where status = 'enviado' group by empresa_id) s
where s.empresa_id = e.id;

create table if not exists public.prospeccao_interacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.prospeccao_empresas(id) on delete cascade,
  tipo text not null check (tipo in (
    'analise', 'mensagens_editadas', 'envio', 'contato_manual', 'resposta', 'interessado', 'sem_interesse', 'optout', 'nota'
  )),
  canal text check (canal in ('whatsapp', 'email', 'telefone', 'presencial', 'outro')),
  descricao text,
  criado_por uuid,
  created_at timestamptz not null default now()
);
create index if not exists prospeccao_interacoes_empresa_idx on public.prospeccao_interacoes (empresa_id, created_at desc);

alter table public.prospeccao_interacoes enable row level security;
grant select on public.prospeccao_interacoes to authenticated;
grant all on public.prospeccao_interacoes to service_role;
drop policy if exists "control center admins read interacoes" on public.prospeccao_interacoes;
create policy "control center admins read interacoes" on public.prospeccao_interacoes
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));

alter table public.prospeccao_config
  add column if not exists followup_ativo boolean not null default false,
  add column if not exists exigir_personalizada boolean not null default true,
  add column if not exists finalidade text not null default
    'Prospecção comercial B2B da AMT Sistemas & Soluções (legítimo interesse): apresentar soluções de tecnologia a empresas com dados públicos de contato. Quem pedir para não receber contatos entra na lista de supressão e não é mais contatado.';

update public.prospeccao_config set remetente_nome = 'AMT Sistemas & Soluções' where id = 1 and remetente_nome = 'AMT Sistemas';
