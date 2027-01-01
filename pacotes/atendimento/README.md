# @amtsistemas/atendimento

Motor de atendimento da AMT Sistemas: fluxo de bot para WhatsApp (blocos de mensagem, menu, pergunta, condição,
horário, PIX, transferência para a equipe), sem IA. Usado pelo AMT Assist e pelo chatbot do AMT Dojo Manager.

- `@amtsistemas/atendimento` — funções puras, sem rede nem banco: validação do fluxo (`fluxo`), execução passo a passo
  (`motor`), conferência do grafo (`grafo`), horário de atendimento (`horario`), PIX copia e cola (`pix`), texto de
  saída para o WhatsApp (`saida`, `whatsapp`), situação da conversa (`conversa`), QR em PNG (`qr-png`) e regras de mídia
  (`midia`). Cada módulo também sai sozinho (`@amtsistemas/atendimento/motor`, ...).
- `@amtsistemas/atendimento/react` — editor de fluxograma (React Flow) e simulador.

## Editor

```tsx
import { ReactFlowProvider } from "@xyflow/react";
import { EditorFluxo, type AdaptadorEditor } from "@amtsistemas/atendimento/react";
import "@amtsistemas/atendimento/estilo.css";

const adaptador: AdaptadorEditor = {
  salvarRascunho: ({ id, nome, rascunho }) => api.salvar(id, nome, rascunho),
  publicar: ({ id }) => api.publicar(id),            // { ok: boolean }
  salvarPix: (pix) => api.salvarPix(pix),             // { ok: true } | { ok: false, erro }
  enviarMidia: (arquivo) => api.enviarMidia(arquivo), // { tipo, url, nome }; use conferirMidia antes de subir
  avisar: { sucesso: toast.success, erro: toast.error },
  Link,                                               // o Link do roteador do sistema
  rotas: { fluxos: "/atendimento/fluxos", horario: "/atendimento/horario" },
  acoesTopo: <BotaoTema />,                           // opcional
  escuro: false,                                      // opcional
};

<ReactFlowProvider>
  <EditorFluxo inicial={dados} adaptador={adaptador} />
</ReactFlowProvider>;
```

O editor usa classes do Tailwind v4 com os tokens do shadcn (`bg-card`, `text-muted-foreground`, `border-border`...).
No CSS do sistema, inclua o pacote na busca de classes:

```css
@source "../node_modules/@amtsistemas/atendimento/dist";
```

## Desenvolvimento

```sh
npm install
npm test          # node --test (Node 22.18+ roda .ts direto)
npm run typecheck
npm run build     # gera dist/
```

Publicação: `npm publish` a partir desta pasta, com a conta da AMT Sistemas.
