-- AMT Atende — mensalidade pelo Mercado Pago (decisão do dono, 26/12/2026): uma fatura por período, paga no checkout
-- do Mercado Pago (PIX, cartão ou boleto). Preço por tabela (`tabela_preco`): preço novo vale só para assinatura nova
-- (regras em src/lib/atendimento/cobranca.ts). Faturas são gravadas só pelo servidor (chave admin); a empresa só lê as
-- próprias.

alter table public.atd_assinaturas
  add column ciclo text not null default 'mensal' check (ciclo in ('mensal', 'anual')),
  add column tabela_preco text not null default '2026-12',
  add column valor_centavos integer check (valor_centavos is null or valor_centavos > 0),
  -- Quando a empresa escolheu o plano. Nulo: ainda não assinou (só teste) ou cancelou.
  add column assinada_em timestamptz;

create table public.atd_pagamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  plano text not null check (plano in ('essencial', 'profissional')),
  ciclo text not null check (ciclo in ('mensal', 'anual')),
  valor_centavos integer not null check (valor_centavos > 0),
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'estornado', 'cancelado')),
  -- Forma usada no Mercado Pago (pix, credit_card, ticket...), quando paga.
  forma text,
  vencimento date not null,
  -- Até quando esta fatura, paga, libera o robô (vencimento + 1 mês ou + 12 meses, fim do dia em Brasília).
  periodo_ate timestamptz not null,
  pago_em timestamptz,
  link text,
  link_expira_em timestamptz,
  mp_preferencia_id text,
  mp_pagamento_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index atd_pagamentos_empresa_idx on public.atd_pagamentos (empresa_id, vencimento desc);
-- Uma fatura em aberto por empresa: dois cliques em "Pagar" não geram duas.
create unique index atd_pagamentos_uma_aberta on public.atd_pagamentos (empresa_id) where status = 'pendente';
create trigger trg_atd_pagamentos_updated before update on public.atd_pagamentos
  for each row execute function public.tg_set_updated_at();

alter table public.atd_pagamentos enable row level security;
revoke all on public.atd_pagamentos from anon;

create policy "atd_pagamentos_membro_le" on public.atd_pagamentos for select to authenticated
  using (public.is_company_member((select auth.uid()), empresa_id));
