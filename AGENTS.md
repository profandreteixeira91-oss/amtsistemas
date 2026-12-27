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

## AMT Assist (chatbot de atendimento, `/atendimento`)

- Nome do produto: **AMT Assist** (era AMT Atende até 27/12/2026; decisão do dono). O nome aparece por `ATD_NOME`
  (`components/atendimento/atd-ui.tsx`); identificadores internos (`atd_*`, `/atendimento`, instâncias `atd-*`) ficam.
  `/amt-atende` redireciona (301) para `/amt-assist`. Marca em `public/brand/assist-*` (símbolo, letreiro claro/branco,
  horizontal e ícones), feita no padrão da família (AMT em letra geométrica com o M na cor do produto, âmbar; nome
  espaçado embaixo); o gerador fica fora do Git.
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
- Mensalidade (`/atendimento/assinatura`): Mercado Pago (decisão do dono, 26/12/2026, no lugar do Asaas), sem
  assinatura recorrente no provedor: "Assinar" só grava plano e ciclo (`assinada_em`), e cada período é uma fatura em
  `atd_pagamentos`, criada no clique em "Pagar" (`linkDaFatura`), paga no checkout do Mercado Pago (PIX, cartão ou boleto;
  anual parcela no cartão). Uma fatura em aberto por empresa (índice único); link vale 7 dias. Sem fidelidade. Preços só em
  `cobranca.ts` (`precoDoPlano`, por `tabela_preco`; preço novo = tabela nova, as antigas ficam e cada assinatura guarda a
  sua; quem troca de plano mantém a tabela, quem volta depois de cancelar entra na atual); anual = 10 mensalidades. Plano
  só é vendido com `disponivel: true` (o Profissional espera o Instagram existir). Vencimento em `proximoVencimento`: fim
  do teste (quem assina no teste não perde dias) ou do período pago, mesmo vencido, dentro da tolerância de 3 dias. O
  período pago sai só das faturas pagas (`aposPagamentos`: cada uma libera do vencimento até o mesmo dia do mês ou ano
  seguinte); estorno tira. O pagamento muda a fatura só por `faturaAposPagamentoMp` (aprovado no valor; estorno do mesmo
  pagamento). Webhook `/api/public/atendimento/mercadopago?t=ATD_MP_WEBHOOK_TOKEN` (o endereço vai em cada fatura) busca
  o pagamento de novo na API (nunca confia no corpo) e só aceita `external_reference` `atd:<id da fatura>`; a tela também
  confere as faturas recentes. A conta do Mercado Pago é a mesma do Dojo Manager (decisão do dono, 27/12/2026; o webhook do Dojo ignora `atd:`). Não há lembrete
  por e-mail: o aviso aparece no painel nos 3 últimos dias. Cancelar cancela a fatura em aberto, vence o link, e o robô
  responde até o fim do que já foi pago.
- Página de divulgação do AMT Assist: `/amt-assist` (pública, no sitemap e no llms.txt). Textos em `site-content.ts`
  (`ATENDE_*`) e preços lidos de `cobranca.ts`: descreva só o que o `/atendimento` já faz e, ao mudar uma tela, regra ou
  preço dele, confira esses textos. A ilustração (`components/site/atende-visual.tsx`) é desenho, não print.
- Home (`/`): "Sistemas em operação" é um carrossel horizontal que anda sozinho (`CarrosselSistemas` em `routes/index.tsx`),
  com pausa, setas, arrastar e parado para quem pede menos animação. Sistema novo entra na lista `sistemas`; projeto de
  cliente só com a autorização dele.
