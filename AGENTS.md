<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Prospecção (Control Center › Prospecção)

- Desde 24/12/2026 (decisão do dono) a prospecção da AMT Sistemas roda **no AMT Social** (`H:/Projetos/amt-social`,
  `modules/amtsistemas`: empresas recém-abertas do CNPJ, só por e-mail, pelo Gmail da AMT). A Edge Function `prospeccao`
  daqui ficou desligada (`prospeccao_config.email_ativo`, `rodada_ativa` e `followup_ativo` falsos): não religue, senão
  as empresas recebem e-mail em dobro. O SAIR e os contatados daqui foram levados para o bloqueio do AMT Social.

## Selo "Desenvolvido pela AMT Sistemas" (todos os sistemas)

- Todo sistema ou site novo da AMT leva o selo "Desenvolvido pela AMT Sistemas"
  (decisão do dono, 27/12/2026, divulgação orgânica): no rodapé do site, na barra lateral do painel e na tela de login.
  O link vai para `https://amtsistemas.com.br/?utm_source=<sistema-lugar>&utm_medium=selo&utm_campaign=feito-pela-amt`,
  abre em outra aba (`rel="noopener"`, sem `noreferrer`) e cada lugar tem o seu `utm_source`, contado em /admin ›
  Visitas. Aqui o componente é `SeloAmtSistemas` (`components/site/SeloAmtSistemas.tsx`; origem nova entra em
  `OrigemSelo`); no Dojo Manager é o `MadeByAmt`. Projeto novo cria o seu selo já no primeiro layout.

## Visitas do site (/admin › Visitas)

- Dois sites na mesma tela (`src/lib/admin/visit-sites.ts`): AMT Sistemas (banco deste projeto) e AMT Dojo Manager
  (banco do Dojo, pela Edge Function `platform-overview` de lá, ações `visits_report`/`visits_recent`; páginas nomeadas
  por padrão do endereço em `src/lib/dojo-pages.ts`, quem decide o que conta é o `isFunnelPath` do Dojo). No Dojo o
  visitante é a sessão da aba e os nomes de origem vêm de `dojo_funnel_source` (minúsculas, `dojoSourceLabel`).
- O `VisitTracker` conta só visita de pessoa (a mesma regra do `DojoVisitTracker` do Dojo Manager, 02/01/2027): a
  página vista espera o 1º gesto (toque, clique, tecla ou roda do mouse; mousemove não, o Chrome dispara um sozinho) e
  manda `gesture: true`, que `recordVisit` exige (`sem-gesto`). Leitor de link (Meta, WhatsApp) abre a página com
  navegador comum e não gesticula: as "visitas" do Facebook de 28/12 e 02/01 vieram de Prineville e Dublin (centros de
  dados da Meta). A origem (UTM, site) é lida quando a página abre e vai na 1ª visita enviada.
- Páginas contadas (o site inteiro, decisão do dono em 02/01/2027): só as de `SITE_PAGES` em `src/lib/site-pages.ts`
  (nome e área de cada uma no relatório, mais `/lp/<slug>`), usado pelo contador, por `recordVisit` e pela tela. Fora:
  áreas com login, portal do cliente (o endereço leva o código), widget de suporte e testes. Página pública nova entra
  em `SITE_PAGES`.
- Relatório: `site_visits_report_v2` (período livre, filtros de página/área, origem e aparelho que valem para tudo,
  rejeição, mapa dia × hora); a "visita" é o visitante no dia, com a origem da 1ª chegada. Os nomes de origem saem de
  `site_visit_source` no banco e de `originName` (`lib/admin/visits.ts`) na tela: mudou um, mude o outro.

## AMT Assist (chatbot de atendimento, `/atendimento`)

- Nome do produto: **AMT Assist** (era AMT Atende até 27/12/2026; decisão do dono). O nome aparece por `ATD_NOME`
  (`components/atendimento/atd-ui.tsx`); identificadores internos (`atd_*`, `/atendimento`, instâncias `atd-*`) ficam.
  `/amt-atende` redireciona (301) para `/amt-assist`. Marca em `public/brand/assist-*` (letreiro claro/branco, horizontal,
  símbolo e ícones), feita sobre o logo da AMT Sistemas (decisão do dono, 27/12/2026): o símbolo vetorizado (A e T
  azul-marinho `#003063`, M e quadradinhos verde-petróleo `#009698`), com o ponto da órbita virando um balão de conversa,
  e "ASSIST" espaçado embaixo; o ícone usa o A, a órbita em degradê e o balão. O gerador fica fora do Git.
- Tema claro e escuro só na área `/atendimento` (`components/atendimento/tema.tsx`): a escolha fica no navegador
  (`atd-tema`, padrão = sistema), o `<html>` ganha `atd` + `dark` ou `atd-claro` (tokens do claro em `styles.css`) e o
  script `SCRIPT_TEMA_ATD` do `__root` aplica antes de pintar. Tela nova usa os tokens (`bg-card`, `border`,
  `text-muted-foreground`) ou par `cor dark:cor`, nunca `white/`/`black/` fixos. Telas do painel usam `AtdShell` (barra
  lateral no computador, barra de baixo no celular) e `CabecalhoPagina`; item novo do menu entra em `NAVEGACAO`.
- Escopo e decisões do dono em `docs/atendimento/escopo.md`. Só receptivo: o robô responde quando o cliente escreve e
  nunca inicia conversa, campanha nem sequência. Sem IA na 1ª versão.
- As regras ficam em funções puras de `src/lib/atendimento` (`motor.ts`, `fluxo.ts`, `grafo.ts`, `pix.ts`,
  `horario.ts`, `assinatura.ts`, `saida.ts`, `whatsapp.ts`, `conversa.ts`), testadas com `npm test`. O editor, o canal e o simulador só chamam essas funções.
- Tabelas `atd_*`, sempre com `empresa_id` e RLS por membro (`membros`). Conta nova só por `atd_criar_conta` (servidor,
  chave admin): teste grátis de 14 dias, um por CPF/CNPJ. O navegador grava só o rascunho do fluxo; publicar passa por
  `atdPublicarFluxo`, que confere o fluxo inteiro (`conferirRascunho`) e grava `publicado` com a chave admin (o gatilho
  `atd_fluxo_protege_publicado` barra o resto).
- Bloco novo: entra em `blocoSchema`, `saidasDoBloco`, `validarFluxo`, no `switch` do motor, em `grafo.ts` (`saidas`,
  `ligarSaida`, `novoBloco`, `resumoBloco`), no `PainelBloco` e em `blocos-visual.ts`, com teste.
- PIX: BR Code estático gerado na hora por `gerarPix` direto na chave da empresa (`atd_config.pix`), sem gateway; o robô
  não confirma pagamento. Mudou o gerador, rode o teste do exemplo oficial do Banco Central (`pix.test.ts`).
- Mídia do fluxo no bucket público `atd-midia`, na pasta `<empresa_id>/`, nome uuid; só o admin da empresa grava.
  Tipos limitados (sem SVG/HTML), 16 MB.
- Modelos por tipo de negócio só em `src/lib/atendimento/modelos.ts` (`montarModelo`, assistente em
  `/atendimento/fluxos/novo`). O que o dono não preencheu sai do texto (nunca "[preencha]"); depois do PIX o fluxo sempre
  passa para a equipe, para o comprovante não reabrir o menu. Todo modelo publica sem erro nem aviso
  (`modelos.test.ts`). Segmento novo também muda o check de `atd_fluxos.modelo` (migration).
- Simulador do editor (botão "Testar"): roda o rascunho no mesmo `proximoPasso` e mostra a saída de `paraCanal`
  (`saida.ts`), a mesma que o envio do WhatsApp/Instagram usa. Formato novo de mensagem para o cliente entra em
  `paraCanal`, não no simulador nem no canal.
- Horário de atendimento (`/atendimento/horario`, `atd_config.horario` + `fuso`): regras só em `horario.ts`
  (`estaAberto`, `validarGrade`, `resumirGrade`). Grade vazia = 24 horas. `{nome}`, `{empresa}` e `{horario}` são
  preenchidos pelo motor em todo texto (`VARIAVEIS_RESERVADAS`; Pergunta não guarda resposta com esses nomes). O
  simulador força aberto/fechado por `forcarHorario`, sem trocar a grade.
- WhatsApp (`/atendimento/canais`): uma instância da Evolution por empresa (`instanciaDaEmpresa` = `atd-<empresa_id>`),
  conectada por QR Code ou código de pareamento; chamadas só em `evolution.server.ts` (segredos do Worker
  `EVOLUTION_API_URL` e `EVOLUTION_API_KEY`, nunca `VITE_`). O webhook `/api/public/atendimento/whatsapp/<canal>` exige
  o segredo do canal (`atd_canais_segredos.webhook_segredo`) no cabeçalho `x-atd-token` e só aceita evento da instância
  do canal. Leitura do webhook e montagem do envio em `whatsapp.ts`; quando o robô responde em `conversa.ts` (assinatura
  liberada, mensagem com menos de `MAX_ATRASO_MIN`, pausa da equipe); gravação e envio em `whatsapp.server.ts`.
  Mensagem do número da empresa que o robô não gravou é a equipe no celular: pausa o robô na conversa por
  `devolver_ao_robo_apos_horas`; a transferência do fluxo também. Grupos, status e canais nunca recebem resposta.
  O QR do PIX vai como PNG gerado no servidor (`qr-png.ts`, sem Buffer/zlib, roda no Worker). O servidor da Evolution
  é o mesmo do suporte do Dojo (hoje no PC, `wa.amtsistemas.com.br`); nunca mexer nas instâncias que não são `atd-*`.
- Conversas (`/atendimento/conversas`): toda pessoa da empresa (admin ou equipe) lê e atende. Funções em
  `conversas.functions.ts`: leitura pela RLS; gravação com a chave admin só depois de ler a conversa pela RLS de quem
  pede. Assumir, responder pelo painel ou pelo celular pausam o robô por `devolver_ao_robo_apos_horas` (nunca sem
  prazo); "Devolver ao robô" recomeça pelo Início guardando variáveis e etiquetas (`devolvidaAoRobo`). "Para responder"
  = com a equipe e última mensagem do cliente (`precisaResposta`). Resposta da equipe é gravada com o id do WhatsApp,
  para o webhook não contar de novo. Etiquetas editadas no contato também vão para o estado do robô (o bloco Condição
  lê de lá). Atualiza por consulta periódica (sem Realtime); mídia recebida do cliente ainda não é baixada.
- Mensalidade (`/atendimento/assinatura`): desde 28/12/2026 pela AMT Pagamentos (decisão do dono: núcleo próprio na Efí,
  `pagamentos.amtsistemas.com.br`, repositório `amt-pagamentos`; cliente genérico em `src/lib/amt-pagamentos.server.ts`,
  segredo `AMTPAG_SEGREDO` = o `SEGREDO_ASSIST` do núcleo). "Assinar" grava plano e ciclo (`assinada_em`) e cria a
  assinatura no núcleo (`linkDoNucleo`, id em `atd_assinaturas.amtpag_assinatura_id`, metadados empresa/plano/ciclo/dia),
  que cria a cobrança de cada ciclo e cobra sozinho no Pix Automático ou no cartão salvo. O checkout é a página
  `/atendimento/pagar?t=` (pacote `@amtsistemas/checkout`, sem login: o token é a credencial; o núcleo só aceita a origem
  `https://amtsistemas.com.br`). Trocar plano, ciclo ou valor cancela a assinatura do núcleo (e o Pix Automático) e cria
  outra a partir do próximo vencimento; cancelar cancela no núcleo. Cada cobrança do núcleo vira uma fatura em
  `atd_pagamentos` (`amtpag_cobranca_id`), sempre pelo estado que o aviso assinado (`/api/public/atendimento/amtpag`,
  `processarAvisoNucleo`) ou a consulta ao abrir a tela trazem; pagou, libera até o vencimento seguinte no dia da
  assinatura (`periodoAteNoDia`). O núcleo não aceita vencimento passado: quem paga atrasado vence hoje lá, mas o período
  conta do vencimento real (`primeiroVencimentoNucleo`). Só Pix Automático e cartão (`METODOS_DO_ASSIST`; decisão de
  28/12/2026, vale para toda assinatura dos sistemas AMT). Sem
  fidelidade. Preços só em `cobranca.ts` (`precoDoPlano`, por `tabela_preco`; preço novo = tabela nova, as antigas ficam e
  cada assinatura guarda a sua; quem troca de plano mantém a tabela, quem volta depois de cancelar entra na atual); anual
  = 10 mensalidades. Plano só é vendido com `disponivel: true` (o Profissional espera o Instagram existir). Vencimento em
  `proximoVencimento`: fim do teste (quem assina no teste não perde dias; no checkout só autoriza o Pix Automático ou
  guarda o cartão) ou do período pago, mesmo vencido, dentro da tolerância de 3 dias. O período pago sai só das faturas
  pagas (`aposPagamentos`); estorno tira. Não há lembrete por e-mail: o aviso aparece no painel nos 3 últimos dias.
  Mercado Pago (como era, 26/12/2026): fica só para as faturas antigas, uma fatura por período paga no checkout dele
  (`faturaAposPagamentoMp`; webhook `/api/public/atendimento/mercadopago?t=ATD_MP_WEBHOOK_TOKEN`, que busca o pagamento
  de novo na API e só aceita `external_reference` `atd:<id da fatura>`; a conta é a mesma do Dojo Manager, cujo webhook
  ignora `atd:`). Não crie fatura nova no Mercado Pago.
- Página de divulgação do AMT Assist: `/amt-assist` (pública, no sitemap e no llms.txt). Textos em `site-content.ts`
  (`ATENDE_*`) e preços lidos de `cobranca.ts`: descreva só o que o `/atendimento` já faz e, ao mudar uma tela, regra ou
  preço dele, confira esses textos. A ilustração (`components/site/atende-visual.tsx`) é desenho, não print.
- Home (`/`): "Sistemas em operação" é um carrossel horizontal que anda sozinho (`CarrosselSistemas` em `routes/index.tsx`),
  com pausa, setas, arrastar e parado para quem pede menos animação. Sistema novo entra na lista `sistemas`; projeto de
  cliente só com a autorização dele.
