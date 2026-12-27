# AMT Atende — chatbot de atendimento (escopo)

Produto por assinatura da AMT Sistemas: cada empresa monta, sem programar, o fluxo de atendimento do próprio WhatsApp
e Instagram Direct. Nome provisório (o dono decide depois). **Sem domínio próprio**: fica dentro do AMT Sistemas
(`amtsistemas.com.br/atendimento`), decisão do dono em 26/12/2026. Escopo iniciado em 26/12/2026.

## Decisões do dono (26/12/2026)

1. **Só receptivo**: o robô só responde quando o cliente escreve. Nunca dispara campanha, sequência nem follow-up.
2. **Treinamento pelo dono**: o dono cria e ajusta o fluxo. Modelos prontos por segmento são o ponto de partida,
   preenchidos com os dados do negócio.
3. **Fluxograma** no estilo das ferramentas de automação do mercado (BotConversa, ManyChat, Typebot).
4. **Acesso pelo AMT Sistemas**, configurável no computador e no celular.
5. **Sem IA na 1ª versão**: responde só pelo fluxo. IA fica para depois, como bloco opcional.
6. **WhatsApp pelo QR Code (Evolution)** primeiro; o motor nasce separado do canal para receber a API oficial depois.
7. **Modelos da 1ª versão**: pousada/hospedagem, passeio/receptivo, restaurante, comércio e serviços.
8. **WhatsApp e Instagram Direct juntos** desde a 1ª versão.

## Acesso e cobrança (decisão do dono, 26/12/2026)

- **Uso só com login**: a empresa cria a conta (responsável + empresa) e entra em `amtsistemas.com.br/atendimento`
  para tudo (fluxos, canais, conversas). Nada do produto funciona sem conta. Login do Supabase Auth do amtsistemas
  (e-mail + senha, e-mail confirmado), e cada pessoa da equipe tem o próprio login, ligado à empresa por `membros`.
- **Pago mensalmente**: assinatura mensal pelo Asaas que já existe (PIX mensal ou cartão recorrente), na tabela
  `assinaturas` da empresa.
- Sem pagamento: aviso antes do vencimento e no atraso; depois de uma tolerância curta o robô para de responder (a
  conversa cai para a equipe, nunca some) e o painel fica só para pagar. Fluxos, conversas e canais ficam guardados e
  voltam ao pagar.
- **Teste grátis de 14 dias** (decisão do dono, 26/12/2026), um por CNPJ/CPF; a cobrança mensal começa depois dele.

## Regras do motor

- Responde só a mensagem recebida (receptivo). Ignora grupos, status/stories, as próprias mensagens e respostas
  automáticas de outros robôs (saudação/ausência do WhatsApp Business, menus de robô), para não criar laço entre robôs.
- Limite por contato (ex.: no máximo N respostas por minuto) como trava contra laço.
- Mensagem de uma pessoa da equipe para o contato pausa o robô naquela conversa (como o `takeover` do suporte). Volta
  quando a equipe devolver ou depois do prazo que a empresa escolher.
- Conversa parada há X horas recomeça do Início na próxima mensagem.
- Instagram: só dentro da janela de 24 h aberta pelo cliente (regra da Meta). Combina com o receptivo.
- O fluxo é o mesmo nos dois canais; o canal só muda a forma: menu vira lista numerada no WhatsApp (botões falham na
  conexão não oficial) e respostas rápidas no Instagram.

## Blocos da 1ª versão

| Bloco | O que faz |
|---|---|
| Início | Gatilho: qualquer mensagem, primeira mensagem do contato, palavra-chave, fora do horário |
| Mensagem | Texto com variáveis (`{nome}`, `{empresa}`), imagem, PDF, localização |
| Menu | Opções; aceita o número ou a palavra da opção |
| Pergunta | Guarda a resposta numa variável, com validação (texto, número, data, telefone, e-mail) |
| Condição | Caminho pela variável, dia da semana, horário ou etiqueta |
| Horário de atendimento | Aberto / fechado, pela grade da empresa (fuso `empresas.fuso_horario`) |
| Transferir para atendente | Pausa o robô, avisa a equipe (push) e diz ao cliente quando será atendido |
| Etiqueta / anotação | Marca o contato |
| Ir para | Volta ao menu ou abre outro fluxo |
| Encerrar | Fecha o atendimento |

Editor: fluxograma (`@xyflow/react`, já no projeto) no computador e **modo lista** do mesmo fluxo no celular. Rascunho e
publicado separados; simulador ("Testar") no navegador; validação antes de publicar (caminho sem saída, opção sem
ligação, bloco solto).

## Modelos

Assistente no primeiro acesso: segmento + dados (nome, horário, endereço, Instagram, PDF de preços/cardápio, chave PIX
só como texto) → gera o fluxo preenchido, que o dono ajusta.

- **Pousada / hospedagem**: datas, nº de hóspedes, valores, como chegar, check-in/check-out, atendente para fechar.
- **Passeio / receptivo**: passeios, horários conforme a maré, ponto de encontro, o que levar, atendente para reservar.
- **Restaurante**: cardápio, horário, reserva de mesa, delivery.
- **Comércio e serviços**: horário, localização, catálogo, atendente.

## Telas (área da empresa, `amtsistemas.com.br/atendimento`)

Separada do `/crm` (CRM interno da AMT, sem empresa) e do Control Center (`/admin`).

- Início (resumo do dia), Fluxos (lista + editor + simulador), Conversas (caixa de entrada: responder, assumir,
  devolver ao robô), Canais (conectar WhatsApp por QR e Instagram pelo login da Meta), Equipe, Empresa (dados e
  horário), Assinatura.
- Instalável na tela do celular (PWA) com push quando alguém pede atendente.

## Arquitetura

- **Empresas**: tabelas `empresas` e `membros` que já existem; toda tabela nova tem `empresa_id` e RLS por membro.
- **Planos e cobrança**: módulos (`amt_modulos`, `amt_plano_modulos`) e Asaas que já existem.
- **Motor**: Edge Function recebe o webhook da Evolution (WhatsApp) e o da Meta (Instagram), acha a empresa pelo canal,
  avança a conversa (bloco atual + variáveis guardadas) e responde pelo mesmo canal. Função pura de "próximo passo"
  (fluxo + estado + mensagem → respostas + novo estado), testável sem rede, usada pelo motor e pelo simulador.
- **WhatsApp**: uma instância da Evolution por empresa, conectada pelo QR Code.
- **Instagram**: Instagram API com login do Instagram (conta profissional), webhook de mensagens, permissão
  `instagram_business_manage_messages`.

## Pré-requisitos fora do código

- **Servidor da Evolution**: hoje roda no PC do dono (desde 25/12/2026). Precisa de servidor de verdade antes do
  primeiro cliente pagante.
- **Meta**: app em modo ativo com acesso avançado à permissão de mensagens do Instagram → verificação da empresa AMT
  Sistemas na Meta (CNPJ) + revisão do app com vídeo. Até a aprovação, as empresas piloto entram como testadoras do app.
- **Termos de uso e privacidade** do AMT Atende (guarda conversas de clientes de terceiros), mais a URL de exclusão de
  dados que a Meta exige.

## Preço (sugestão, a decidir)

Essencial R$ 97/mês (1 WhatsApp + 1 Instagram, 3 fluxos, 1 atendente) · Profissional R$ 197/mês (fluxos ilimitados,
3 atendentes, relatórios) · teste grátis de 14 dias.

## Etapas

1. **Versão 1 (para vender)**: login da empresa, Canais (WhatsApp por QR, Instagram), editor com os 10 blocos
   (fluxograma + lista), 4 modelos, simulador, motor receptivo, transferir para atendente, Conversas, horário.
2. **Versão 2**: relatórios (atendimentos, onde a pessoa desiste do fluxo, horários de pico), mais atendentes, mais
   mídias e validações.
3. **Versão 3**: bloco de IA opcional, API oficial do WhatsApp, PIX com conferência de comprovante.
