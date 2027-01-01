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

## Consulta aos dados do sistema (0.2.0)

O bloco **Consulta ao sistema** responde com dados de verdade (ex.: a mensalidade do aluno). O motor continua puro: o
sistema carrega os dados antes e entrega um resolvedor síncrono em `Contexto.consultar`.

```ts
const consultar: ResolverConsulta = (fonte, variaveis) =>
  fonte === "mensalidade"
    ? { situacao: "ok", acoes: [{ tipo: "texto", texto: "Janeiro: R$ 150,00, vence dia 10" }] }
    : null; // null = indisponível: o motor chama a equipe
```

`situacao` escolhe a saída do bloco (`ok` → Respondeu, `vazio` → Nada encontrado, `sem_cadastro` → Sem cadastro; saída
não ligada segue por Respondeu). Uma ação `{ tipo: "sistema", fonte, dados }` é um pedido ao sistema (ex.: registrar a
aula experimental): sai como evento interno, quem chama executa e o simulador só mostra. Os textos da fonte não passam
pela troca de `{variáveis}`.

No editor, o adaptador recebe `consultas: { fontes, contatosTeste, preparar }` (sem isso o bloco não aparece na paleta)
e, se quiser, `ocultarBlocos`. Na publicação, passe as mesmas fontes para `conferirRascunho(..., { fontes })`.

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
