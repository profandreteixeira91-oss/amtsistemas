-- AMT Atende (chatbot de atendimento, escopo em docs/atendimento/escopo.md): base.
-- A empresa cliente usa as tabelas `empresas` e `membros` que já existem (o dono vira `admin` pelo gatilho
-- `trg_empresa_criada`). Tudo do produto fica nas tabelas `atd_*`, sempre com `empresa_id` e RLS por membro.
-- Conta nova só nasce por `atd_criar_conta` (chamada pelo servidor, que valida o CPF/CNPJ), com teste grátis de
-- 14 dias e um teste por documento.

-- ============ ASSINATURA (teste grátis + mensalidade) ============
create table public.atd_assinaturas (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  plano text not null default 'essencial' check (plano in ('essencial', 'profissional')),
  status text not null default 'teste' check (status in ('teste', 'ativa', 'cancelada', 'suspensa')),
  teste_inicio timestamptz not null default now(),
  teste_fim timestamptz not null,
  periodo_fim timestamptz,
  -- CPF (11) ou CNPJ (14, pode ter letras desde 2026), só letras maiúsculas e números. Um teste por documento.
  documento text not null unique check (documento ~ '^[0-9A-Z]{11}([0-9A-Z]{3})?$'),
  documento_tipo text not null check (documento_tipo in ('cpf', 'cnpj')),
  segmento text check (segmento in ('pousada', 'passeio', 'restaurante', 'comercio')),
  cancelada_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ CONFIGURAÇÃO DO ATENDIMENTO ============
create table public.atd_config (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  -- GradeHorario de src/lib/atendimento/horario.ts: { "1": [{ "inicio": "08:00", "fim": "18:00" }], ... }
  horario jsonb not null default '{}'::jsonb check (jsonb_typeof(horario) = 'object'),
  fuso text not null default 'America/Sao_Paulo',
  reiniciar_apos_horas integer not null default 12 check (reiniciar_apos_horas between 1 and 168),
  devolver_ao_robo_apos_horas integer not null default 12 check (devolver_ao_robo_apos_horas between 1 and 720),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ FLUXOS ============
create table public.atd_fluxos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  ativo boolean not null default false,
  -- Formato de src/lib/atendimento/fluxo.ts (fluxoSchema). O motor só usa `publicado`.
  rascunho jsonb not null default '{"versao":1,"blocos":[]}'::jsonb check (pg_column_size(rascunho) < 512000),
  publicado jsonb check (publicado is null or pg_column_size(publicado) < 512000),
  publicado_em timestamptz,
  publicado_por uuid references auth.users(id) on delete set null,
  modelo text check (modelo in ('pousada', 'passeio', 'restaurante', 'comercio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index atd_fluxos_empresa_idx on public.atd_fluxos (empresa_id);

-- ============ CANAIS (WhatsApp pela Evolution, Instagram pela Meta) ============
create table public.atd_canais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tipo text not null check (tipo in ('whatsapp', 'instagram')),
  nome text,
  status text not null default 'desconectado' check (status in ('desconectado', 'conectando', 'conectado', 'erro')),
  -- Telefone do WhatsApp ou @ do Instagram, para mostrar no painel.
  identificador text,
  -- Nome da instância na Evolution ou id da conta profissional do Instagram.
  externo_id text,
  ultimo_status_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tipo, externo_id)
);
create index atd_canais_empresa_idx on public.atd_canais (empresa_id);

-- Tokens e segredos de webhook: só o servidor lê (RLS ligada e nenhuma política).
create table public.atd_canais_segredos (
  canal_id uuid primary key references public.atd_canais(id) on delete cascade,
  token text,
  webhook_segredo text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  updated_at timestamptz not null default now()
);

-- ============ CONTATOS, CONVERSAS E MENSAGENS ============
create table public.atd_contatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  canal_id uuid not null references public.atd_canais(id) on delete cascade,
  -- Telefone/JID no WhatsApp, id do usuário no Instagram.
  externo_id text not null,
  nome text,
  telefone text,
  etiquetas text[] not null default '{}',
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (canal_id, externo_id)
);
create index atd_contatos_empresa_idx on public.atd_contatos (empresa_id);

create table public.atd_conversas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  canal_id uuid not null references public.atd_canais(id) on delete cascade,
  contato_id uuid not null unique references public.atd_contatos(id) on delete cascade,
  -- Estado do motor (src/lib/atendimento/motor.ts › Estado).
  estado jsonb not null default '{}'::jsonb,
  status text not null default 'robo' check (status in ('robo', 'humano', 'encerrada')),
  robo_pausado_ate timestamptz,
  atendente_id uuid references auth.users(id) on delete set null,
  ultima_mensagem_em timestamptz,
  nao_lidas integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index atd_conversas_lista_idx on public.atd_conversas (empresa_id, ultima_mensagem_em desc nulls last);

create table public.atd_mensagens (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  conversa_id uuid not null references public.atd_conversas(id) on delete cascade,
  direcao text not null check (direcao in ('entrada', 'saida')),
  origem text not null check (origem in ('cliente', 'robo', 'equipe')),
  tipo text not null default 'texto' check (tipo in ('texto', 'menu', 'imagem', 'documento', 'audio', 'video', 'localizacao', 'outro')),
  texto text,
  midia jsonb,
  -- Id da mensagem no WhatsApp/Instagram: o mesmo evento repetido pelo webhook não grava duas vezes.
  externo_id text,
  autor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (conversa_id, externo_id)
);
create index atd_mensagens_conversa_idx on public.atd_mensagens (conversa_id, created_at desc);

-- ============ updated_at ============
create trigger trg_atd_assinaturas_updated before update on public.atd_assinaturas for each row execute function public.tg_set_updated_at();
create trigger trg_atd_config_updated before update on public.atd_config for each row execute function public.tg_set_updated_at();
create trigger trg_atd_fluxos_updated before update on public.atd_fluxos for each row execute function public.tg_set_updated_at();
create trigger trg_atd_canais_updated before update on public.atd_canais for each row execute function public.tg_set_updated_at();
create trigger trg_atd_canais_segredos_updated before update on public.atd_canais_segredos for each row execute function public.tg_set_updated_at();
create trigger trg_atd_contatos_updated before update on public.atd_contatos for each row execute function public.tg_set_updated_at();
create trigger trg_atd_conversas_updated before update on public.atd_conversas for each row execute function public.tg_set_updated_at();

-- ============ RLS ============
-- Leitura: membros da empresa. Escrita pelo painel: só o que o dono edita direto (fluxos e configuração).
-- Assinatura, canais, contatos, conversas e mensagens são gravados pelo servidor (service role).
alter table public.atd_assinaturas enable row level security;
alter table public.atd_config enable row level security;
alter table public.atd_fluxos enable row level security;
alter table public.atd_canais enable row level security;
alter table public.atd_canais_segredos enable row level security;
alter table public.atd_contatos enable row level security;
alter table public.atd_conversas enable row level security;
alter table public.atd_mensagens enable row level security;

revoke all on public.atd_assinaturas, public.atd_config, public.atd_fluxos, public.atd_canais, public.atd_canais_segredos,
  public.atd_contatos, public.atd_conversas, public.atd_mensagens from anon;
revoke all on public.atd_canais_segredos from authenticated;

create policy "atd_assinaturas_membro_le" on public.atd_assinaturas for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));

create policy "atd_config_membro_le" on public.atd_config for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
create policy "atd_config_admin_edita" on public.atd_config for update to authenticated
  using (public.is_company_admin((select auth.uid()), empresa_id))
  with check (public.is_company_admin((select auth.uid()), empresa_id));

create policy "atd_fluxos_membro_le" on public.atd_fluxos for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
create policy "atd_fluxos_admin_cria" on public.atd_fluxos for insert to authenticated
  with check (public.is_company_admin((select auth.uid()), empresa_id));
create policy "atd_fluxos_admin_edita" on public.atd_fluxos for update to authenticated
  using (public.is_company_admin((select auth.uid()), empresa_id))
  with check (public.is_company_admin((select auth.uid()), empresa_id));
create policy "atd_fluxos_admin_apaga" on public.atd_fluxos for delete to authenticated
  using (public.is_company_admin((select auth.uid()), empresa_id));

create policy "atd_canais_membro_le" on public.atd_canais for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
create policy "atd_contatos_membro_le" on public.atd_contatos for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
create policy "atd_conversas_membro_le" on public.atd_conversas for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
create policy "atd_mensagens_membro_le" on public.atd_mensagens for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));

-- O dono não publica direto pelo banco: `publicado` só muda pelo servidor, que valida o fluxo antes.
-- security invoker: current_user é o papel de quem gravou (authenticated pelo painel, service_role pelo servidor).
create or replace function public.atd_fluxo_protege_publicado() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') and (
       new.publicado is distinct from old.publicado
    or new.publicado_em is distinct from old.publicado_em
    or new.publicado_por is distinct from old.publicado_por
    or new.empresa_id is distinct from old.empresa_id
  ) then
    raise exception 'Publicar o fluxo é feito pelo painel (validação antes de publicar).' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_atd_fluxos_protege before update on public.atd_fluxos
  for each row execute function public.atd_fluxo_protege_publicado();

create or replace function public.atd_fluxo_novo_sem_publicado() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    new.publicado := null;
    new.publicado_em := null;
    new.publicado_por := null;
    new.ativo := false;
  end if;
  return new;
end $$;
create trigger trg_atd_fluxos_novo before insert on public.atd_fluxos
  for each row execute function public.atd_fluxo_novo_sem_publicado();

-- ============ CRIAR CONTA (só o servidor chama, depois de validar o documento) ============
create or replace function public.atd_criar_conta(
  p_user uuid,
  p_nome_fantasia text,
  p_documento text,
  p_documento_tipo text,
  p_telefone text,
  p_cidade text,
  p_estado text,
  p_segmento text,
  p_teste_fim timestamptz
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid;
begin
  if p_user is null or not exists (select 1 from auth.users where id = p_user) then
    raise exception 'usuario_invalido' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.atd_assinaturas a
    join public.membros m on m.empresa_id = a.empresa_id
    where m.user_id = p_user and m.role = 'admin' and m.ativo
  ) then
    raise exception 'ja_tem_conta' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.atd_assinaturas where documento = p_documento) then
    raise exception 'documento_usado' using errcode = 'P0001';
  end if;

  insert into public.empresas (razao_social, nome_fantasia, telefone, cidade, estado, criada_por)
  values (btrim(p_nome_fantasia), btrim(p_nome_fantasia), nullif(btrim(p_telefone), ''), nullif(btrim(p_cidade), ''),
          nullif(upper(btrim(p_estado)), ''), p_user)
  returning id into v_empresa;

  insert into public.atd_assinaturas (empresa_id, documento, documento_tipo, segmento, teste_fim)
  values (v_empresa, p_documento, p_documento_tipo, p_segmento, p_teste_fim);
  insert into public.atd_config (empresa_id) values (v_empresa);
  insert into public.auditoria (empresa_id, user_id, acao, entidade, entidade_id)
  values (v_empresa, p_user, 'atd_conta_criada', 'empresas', v_empresa::text);

  return v_empresa;
end $$;

revoke all on function public.atd_criar_conta(uuid, text, text, text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.atd_criar_conta(uuid, text, text, text, text, text, text, text, timestamptz) to service_role;
