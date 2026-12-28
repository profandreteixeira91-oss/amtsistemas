-- AMT Assist — mensalidade pela AMT Pagamentos (núcleo próprio na Efí, decisão do dono, 27/12/2026): a assinatura vive
-- no núcleo (pagamentos.amtsistemas.com.br), que cria a cobrança de cada ciclo e cobra sozinha no Pix Automático ou no
-- cartão. O Assist guarda o id da assinatura do núcleo e espelha cada cobrança em `atd_pagamentos` pelos avisos
-- assinados (`/api/public/atendimento/amtpag`). As faturas antigas do Mercado Pago continuam como estavam.

alter table public.atd_assinaturas
  add column amtpag_assinatura_id text unique;

alter table public.atd_pagamentos
  add column amtpag_cobranca_id text unique;

-- Uma fatura em aberto por empresa vale só para o Mercado Pago (dois cliques em "Pagar"). No núcleo, uma cobrança
-- vencida e a do ciclo seguinte podem ficar em aberto juntas.
drop index public.atd_pagamentos_uma_aberta;
create unique index atd_pagamentos_uma_aberta on public.atd_pagamentos (empresa_id)
  where status = 'pendente' and amtpag_cobranca_id is null;
