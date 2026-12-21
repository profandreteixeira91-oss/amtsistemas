-- Prospecção automática (decisão do dono em 21/12/2026): sites, sistemas e automações para empresas sem site.
-- - prospeccao_alvos: cidade × segmento que a rodada automática percorre (Alagoas primeiro, depois o Nordeste). A cada
--   rodada do cron, com a reserva baixa, a função `prospeccao` busca o alvo mais antigo no OpenStreetMap.
-- - prospeccao_config: rodada ligada/desligada (desligada), segmentos, dias de reserva, aquecimento (os limites do
--   dia sobem de 30% a 100% em 3 semanas a partir de aquecimento_inicio) e quem escreve as mensagens: a IA local do PC
--   do dono (llama.cpp em H:/ia, busca as empresas por `ia_pendentes` e devolve por `ia_salvar`) ou a OpenAI.
-- - prospeccao_empresas: reserva da empresa para a IA local (para dois pedidos não pegarem a mesma) e erros; nota do
--   lead (0 a 100, faixa quente/morno/frio e motivos, pontuacao.ts) e os sinais dela (situação do site, horário,
--   avaliação recente, rótulo da dor das avaliações — nunca o texto —, franquia).
-- - Nichos (orientações do dono em 21/12/2026): gráficas, comunicação visual e óticas primeiro, depois os outros.
-- - Google Places só com a chave (GOOGLE_PLACES_API_KEY) e abaixo do teto do mês (prospeccao_google_uso), para ficar
--   dentro da cota grátis (1.000 buscas Enterprise e 1.000 detalhes com avaliações por mês, dez/2026).
-- Idempotente.

create table if not exists public.prospeccao_alvos (
  id uuid primary key default gen_random_uuid(),
  cidade text not null,
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  categoria text not null,
  prioridade integer not null default 2,
  buscado_em timestamptz,
  tentado_em timestamptz,
  encontradas integer not null default 0,
  novas integer not null default 0,
  erro text,
  created_at timestamptz not null default now(),
  unique (cidade, uf, categoria)
);
create index if not exists prospeccao_alvos_proximo on public.prospeccao_alvos (prioridade, buscado_em nulls first, tentado_em nulls first);

alter table public.prospeccao_config
  add column if not exists rodada_ativa boolean not null default false,
  add column if not exists rodada_categorias text[] not null default
    '{graficas,comunicacao_visual,oticas,alimentacao,padarias,beleza,saude,pet,hospedagem,automotivo,lojas,servicos,academias}',
  add column if not exists rodada_reserva_dias integer not null default 3 check (rodada_reserva_dias between 1 and 14),
  add column if not exists rodada_busca_em timestamptz,
  add column if not exists rodada_resultado jsonb,
  add column if not exists aquecimento_inicio date,
  add column if not exists ia_motor text not null default 'local' check (ia_motor in ('local', 'openai')),
  add column if not exists ia_local_visto_em timestamptz,
  add column if not exists ia_local_resultado jsonb,
  -- Pesos da nota que sobrescrevem os padrão de pontuacao.ts (ex.: {"sem_site": 35}).
  add column if not exists pontuacao_pesos jsonb not null default '{}'::jsonb,
  add column if not exists rodada_google boolean not null default true,
  add column if not exists google_limite_buscas_mes integer not null default 900 check (google_limite_buscas_mes between 0 and 100000),
  add column if not exists google_limite_detalhes_mes integer not null default 900 check (google_limite_detalhes_mes between 0 and 100000);

alter table public.prospeccao_empresas
  add column if not exists ia_pedido_em timestamptz,
  add column if not exists ia_tentativas integer not null default 0,
  add column if not exists ia_erro text,
  add column if not exists nicho text,
  add column if not exists nota integer check (nota between 0 and 100),
  add column if not exists faixa text check (faixa in ('quente', 'morno', 'frio')),
  add column if not exists motivos text[] not null default '{}',
  add column if not exists nota_em timestamptz,
  add column if not exists situacao_site text check (situacao_site in ('sem_site', 'rede_social', 'quebrado', 'fraco', 'ok', 'a_verificar')),
  add column if not exists operacional boolean,
  add column if not exists tem_horario boolean,
  add column if not exists ultima_avaliacao_em timestamptz,
  add column if not exists dor text,
  add column if not exists franquia boolean not null default false,
  add column if not exists avaliacoes_lidas_em timestamptz;
create index if not exists prospeccao_empresas_nota on public.prospeccao_empresas (status, nota desc nulls last, created_at);

-- Uso do Google Places por mês (AAAA-MM), para o teto da cota grátis.
create table if not exists public.prospeccao_google_uso (
  mes text primary key check (mes ~ '^[0-9]{4}-[0-9]{2}$'),
  buscas integer not null default 0,
  detalhes integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.prospeccao_google_uso enable row level security;
grant select on public.prospeccao_google_uso to authenticated;
grant all on public.prospeccao_google_uso to service_role;
drop policy if exists "control center admins read google uso" on public.prospeccao_google_uso;
create policy "control center admins read google uso" on public.prospeccao_google_uso
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));

alter table public.prospeccao_buscas
  add column if not exists google_requisicoes integer not null default 0,
  add column if not exists custo_estimado_usd numeric(10, 3) not null default 0;
create index if not exists prospeccao_empresas_ia_pendente on public.prospeccao_empresas (created_at)
  where status = 'nova' and mensagens is null;

-- Limites pedidos pelo dono: 10 WhatsApp e 20 e-mails por dia no ritmo de cruzeiro.
update public.prospeccao_config set limite_whatsapp_dia = 10, limite_email_dia = 20 where id = 1;

alter table public.prospeccao_alvos enable row level security;
grant select on public.prospeccao_alvos to authenticated;
grant all on public.prospeccao_alvos to service_role;
drop policy if exists "control center admins read alvos" on public.prospeccao_alvos;
create policy "control center admins read alvos" on public.prospeccao_alvos
  for select to authenticated using (public.is_control_center_admin((select auth.uid())));

-- Alvos: gráficas, comunicação visual e óticas em Alagoas (prioridade 1) e no Nordeste (2); depois os outros
-- segmentos em Alagoas (3) e no Nordeste (4). Os nomes seguem o OpenStreetMap (limite municipal, admin_level 8).
with cidades(cidade, uf, prioridade) as (values
  ('Maceió','AL',1),('Arapiraca','AL',1),('Rio Largo','AL',1),('Palmeira dos Índios','AL',1),('União dos Palmares','AL',1),
  ('Penedo','AL',1),('São Miguel dos Campos','AL',1),('Delmiro Gouveia','AL',1),('Coruripe','AL',1),('Marechal Deodoro','AL',1),
  ('Campo Alegre','AL',1),('Santana do Ipanema','AL',1),('Teotônio Vilela','AL',1),('Atalaia','AL',1),('Pilar','AL',1),
  ('Girau do Ponciano','AL',1),('São Luís do Quitunde','AL',1),('Maragogi','AL',1),('Barra de São Miguel','AL',1),('São Sebastião','AL',1),
  ('Recife','PE',2),('Jaboatão dos Guararapes','PE',2),('Olinda','PE',2),('Caruaru','PE',2),('Petrolina','PE',2),('Paulista','PE',2),
  ('Cabo de Santo Agostinho','PE',2),('Garanhuns','PE',2),
  ('Salvador','BA',2),('Feira de Santana','BA',2),('Vitória da Conquista','BA',2),('Camaçari','BA',2),('Juazeiro','BA',2),
  ('Itabuna','BA',2),('Lauro de Freitas','BA',2),('Ilhéus','BA',2),
  ('Fortaleza','CE',2),('Caucaia','CE',2),('Juazeiro do Norte','CE',2),('Maracanaú','CE',2),('Sobral','CE',2),('Crato','CE',2),
  ('João Pessoa','PB',2),('Campina Grande','PB',2),('Santa Rita','PB',2),('Patos','PB',2),
  ('Natal','RN',2),('Mossoró','RN',2),('Parnamirim','RN',2),('Caicó','RN',2),
  ('Aracaju','SE',2),('Nossa Senhora do Socorro','SE',2),('Lagarto','SE',2),('Itabaiana','SE',2),
  ('Teresina','PI',2),('Parnaíba','PI',2),('Picos','PI',2),
  ('São Luís','MA',2),('Imperatriz','MA',2),('São José de Ribamar','MA',2),('Timon','MA',2),('Caxias','MA',2)
), categorias(categoria) as (
  select unnest(array['graficas','comunicacao_visual','oticas','alimentacao','padarias','beleza','saude','pet','hospedagem','automotivo','lojas','servicos','academias'])
)
insert into public.prospeccao_alvos (cidade, uf, categoria, prioridade)
select c.cidade, c.uf, k.categoria,
  case when k.categoria in ('graficas', 'comunicacao_visual', 'oticas') then c.prioridade else c.prioridade + 2 end
from cidades c cross join categorias k
on conflict (cidade, uf, categoria) do nothing;

-- Configuração já criada antes desta migration: os nichos novos entram na rodada.
update public.prospeccao_config
set rodada_categorias = array(select distinct unnest(rodada_categorias || array['graficas','comunicacao_visual','oticas']))
where id = 1 and not (rodada_categorias @> array['graficas','comunicacao_visual','oticas']);
