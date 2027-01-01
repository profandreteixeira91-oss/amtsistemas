// AMT Assist — o fluxo visto como desenho (blocos + setas) para o editor de arrastar e soltar. Funções puras:
// o editor só chama estas funções e desenha o resultado; nenhuma regra do fluxo mora no componente.
// Cada seta sai de uma "saída" do bloco (chave estável, usada como handle no @xyflow/react).
import type { Bloco, BlocoDe, Fluxo, TipoBloco } from "./fluxo.ts";

export type Saida = { chave: string; rotulo: string; destino: string | undefined };

/** Saídas do bloco, inclusive as que ainda não estão ligadas (o editor mostra a bolinha para puxar a seta). */
export function saidas(b: Bloco): Saida[] {
  switch (b.tipo) {
    case "inicio":
    case "mensagem":
    case "pix":
    case "etiqueta":
      return [{ chave: "proximo", rotulo: "", destino: b.proximo }];
    case "pergunta":
      return [
        { chave: "proximo", rotulo: "Respondeu", destino: b.proximo },
        { chave: "invalido", rotulo: "Não entendeu", destino: b.proximoInvalido },
      ];
    case "menu":
      return [
        ...b.opcoes.map((o, i) => ({
          chave: `opcao:${o.id}`,
          rotulo: `${i + 1}. ${o.rotulo}`,
          destino: o.proximo,
        })),
        { chave: "invalido", rotulo: "Não entendeu", destino: b.proximoInvalido },
      ];
    case "condicao":
      return [
        ...b.regras.map((r, i) => ({
          chave: `regra:${r.id}`,
          rotulo: `Regra ${i + 1}`,
          destino: r.proximo,
        })),
        { chave: "senao", rotulo: "Senão", destino: b.senao },
      ];
    case "horario":
      return [
        { chave: "aberto", rotulo: "Aberto", destino: b.aberto },
        { chave: "fechado", rotulo: "Fechado", destino: b.fechado },
      ];
    case "ir_para":
      return b.destino.tipo === "bloco"
        ? [{ chave: "destino", rotulo: "", destino: b.destino.bloco || undefined }]
        : [];
    case "consulta":
      return [
        { chave: "proximo", rotulo: "Respondeu", destino: b.proximo },
        { chave: "vazio", rotulo: "Nada encontrado", destino: b.vazio },
        { chave: "sem_cadastro", rotulo: "Sem cadastro", destino: b.semCadastro },
      ];
    case "transferir":
    case "encerrar":
      return [];
  }
}

/** Liga (ou desliga, com `destino` vazio) a saída `chave` do bloco. Devolve o mesmo bloco se a saída não existe. */
export function ligarSaida(b: Bloco, chave: string, destino: string | undefined): Bloco {
  const d = destino || undefined;
  switch (b.tipo) {
    case "inicio":
    case "mensagem":
    case "pix":
    case "etiqueta":
      return chave === "proximo" ? { ...b, proximo: d } : b;
    case "pergunta":
      if (chave === "proximo") return { ...b, proximo: d };
      if (chave === "invalido") return { ...b, proximoInvalido: d };
      return b;
    case "menu":
      if (chave === "invalido") return { ...b, proximoInvalido: d };
      if (chave.startsWith("opcao:")) {
        const id = chave.slice(6);
        return { ...b, opcoes: b.opcoes.map((o) => (o.id === id ? { ...o, proximo: d } : o)) };
      }
      return b;
    case "condicao":
      if (chave === "senao") return { ...b, senao: d };
      if (chave.startsWith("regra:")) {
        const id = chave.slice(6);
        return { ...b, regras: b.regras.map((r) => (r.id === id ? { ...r, proximo: d } : r)) };
      }
      return b;
    case "horario":
      if (chave === "aberto") return { ...b, aberto: d };
      if (chave === "fechado") return { ...b, fechado: d };
      return b;
    case "ir_para":
      return chave === "destino" ? { ...b, destino: { tipo: "bloco", bloco: d ?? "" } } : b;
    case "consulta":
      if (chave === "proximo") return { ...b, proximo: d };
      if (chave === "vazio") return { ...b, vazio: d };
      if (chave === "sem_cadastro") return { ...b, semCadastro: d };
      return b;
    case "transferir":
    case "encerrar":
      return b;
  }
}

export function ligar(
  fluxo: Fluxo,
  origem: string,
  chave: string,
  destino: string | undefined,
): Fluxo {
  if (origem === destino) return fluxo;
  return {
    ...fluxo,
    blocos: fluxo.blocos.map((b) => (b.id === origem ? ligarSaida(b, chave, destino) : b)),
  };
}

/** Tira os blocos e desfaz as setas que chegavam neles. O Início não sai (o fluxo precisa dele). */
export function removerBlocos(fluxo: Fluxo, ids: readonly string[]): Fluxo {
  const sai = new Set(ids.filter((id) => fluxo.blocos.find((b) => b.id === id)?.tipo !== "inicio"));
  if (!sai.size) return fluxo;
  const blocos = fluxo.blocos
    .filter((b) => !sai.has(b.id))
    .map((b) =>
      saidas(b).reduce<Bloco>(
        (acc, s) => (s.destino && sai.has(s.destino) ? ligarSaida(acc, s.chave, undefined) : acc),
        b,
      ),
    );
  return { ...fluxo, blocos };
}

export function atualizarBloco(fluxo: Fluxo, bloco: Bloco): Fluxo {
  return { ...fluxo, blocos: fluxo.blocos.map((b) => (b.id === bloco.id ? bloco : b)) };
}

export function moverBloco(fluxo: Fluxo, id: string, posicao: { x: number; y: number }): Fluxo {
  const p = { x: Math.round(posicao.x), y: Math.round(posicao.y) };
  return { ...fluxo, blocos: fluxo.blocos.map((b) => (b.id === id ? { ...b, posicao: p } : b)) };
}

/** Id curto e único no fluxo (ex.: "menu_3"). */
export function novoId(fluxo: Fluxo, prefixo: string): string {
  const usados = new Set(fluxo.blocos.map((b) => b.id));
  for (let n = 1; ; n++) {
    const id = `${prefixo}_${n}`;
    if (!usados.has(id)) return id;
  }
}

/** Blocos que o dono pode arrastar para a tela (o Início já vem no fluxo e é um só). */
export const PALETA: readonly TipoBloco[] = [
  "mensagem",
  "menu",
  "pergunta",
  "pix",
  "horario",
  "condicao",
  "etiqueta",
  "transferir",
  "ir_para",
  "consulta",
  "encerrar",
];

/** Bloco novo, já com um texto de exemplo para o dono só ajustar. */
export function novoBloco(tipo: TipoBloco, id: string, posicao: { x: number; y: number }): Bloco {
  const base = { id, posicao: { x: Math.round(posicao.x), y: Math.round(posicao.y) } };
  switch (tipo) {
    case "inicio":
      return { ...base, tipo, gatilho: "qualquer", palavras: [] };
    case "mensagem":
      return { ...base, tipo, texto: "Olá, {nome}! Seja bem-vindo(a) à {empresa} 😊" };
    case "pix":
      return {
        ...base,
        tipo,
        texto: "Para pagar, é só usar o PIX abaixo 👇",
        valor: { tipo: "aberto" },
        enviarQr: true,
        enviarCopiaECola: true,
        enviarChave: true,
        textoDepois: "Depois de pagar, mande o comprovante aqui 🙂",
      };
    case "menu":
      return {
        ...base,
        tipo,
        texto: "Como posso ajudar? Responda com o número:",
        opcoes: [
          { id: "o1", rotulo: "Opção 1", palavras: [] },
          { id: "o2", rotulo: "Opção 2", palavras: [] },
        ],
        textoInvalido: "Não entendi 🙂 Responda com o número de uma das opções:",
        tentativas: 3,
      };
    case "pergunta":
      return {
        ...base,
        tipo,
        texto: "Qual é o seu nome completo?",
        variavel: "nome_completo",
        validacao: "texto",
        tentativas: 3,
      };
    case "condicao":
      return {
        ...base,
        tipo,
        regras: [{ id: "r1", campo: { tipo: "etiqueta" }, operador: "existe", valor: "" }],
      };
    case "horario":
      return { ...base, tipo };
    case "transferir":
      return {
        ...base,
        tipo,
        texto: "Já chamei alguém da equipe para continuar com você. Aguarde um pouquinho 🙂",
      };
    case "etiqueta":
      return { ...base, tipo, adicionar: [], remover: [] };
    case "ir_para":
      return { ...base, tipo, destino: { tipo: "bloco", bloco: "" } };
    case "consulta":
      return { ...base, tipo, fonte: "" };
    case "encerrar":
      return { ...base, tipo, texto: "Obrigado pelo contato! Se precisar, é só chamar 👋" };
  }
}

/** Fluxo novo: Início ligado a uma mensagem de boas-vindas e a um menu. */
export function fluxoEmBranco(): Fluxo {
  const menu = novoBloco("menu", "menu_1", { x: 40, y: 380 }) as BlocoDe<"menu">;
  return {
    versao: 1,
    blocos: [
      {
        id: "inicio",
        tipo: "inicio",
        gatilho: "qualquer",
        palavras: [],
        proximo: "mensagem_1",
        posicao: { x: 40, y: 0 },
      },
      {
        ...(novoBloco("mensagem", "mensagem_1", { x: 40, y: 170 }) as BlocoDe<"mensagem">),
        proximo: "menu_1",
      },
      menu,
    ],
  };
}

/** Linha curta que aparece dentro da caixa do bloco no desenho. */
export function resumoBloco(b: Bloco): string {
  const corta = (t: string, n = 90) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  switch (b.tipo) {
    case "inicio":
      return b.gatilho === "palavra"
        ? `Quando escrever: ${b.palavras.join(", ") || "(sem palavras)"}`
        : b.gatilho === "primeira"
          ? "Primeira mensagem do contato"
          : "Qualquer mensagem";
    case "mensagem": {
      const anexo = b.midia
        ? { imagem: "🖼️ ", video: "🎬 ", audio: "🎧 ", documento: "📄 " }[b.midia.tipo]
        : "";
      return `${anexo}${b.localizacao ? "📍 " : ""}${corta(b.texto) || (b.midia ? (b.midia.nome ?? "Arquivo") : "(vazia)")}`;
    }
    case "pix":
      return b.valor.tipo === "fixo"
        ? `PIX de ${(b.valor.centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
        : b.valor.tipo === "variavel"
          ? `PIX com o valor de {${b.valor.nome}}`
          : "PIX com valor em aberto";
    case "menu":
    case "pergunta":
      return corta(b.texto);
    case "condicao":
      return `${b.regras.length} ${b.regras.length === 1 ? "regra" : "regras"}`;
    case "horario":
      return "Dentro ou fora do horário de atendimento";
    case "transferir":
      return "Passa a conversa para a equipe";
    case "etiqueta":
      return (
        [...b.adicionar.map((e) => `+${e}`), ...b.remover.map((e) => `−${e}`)].join(" ") ||
        "(sem etiquetas)"
      );
    case "ir_para":
      return b.destino.tipo === "fluxo"
        ? "Abre outro fluxo"
        : b.destino.bloco
          ? `Vai para ${b.destino.bloco}`
          : "(escolha o destino)";
    case "consulta":
      return b.fonte ? `Consulta: ${b.fonte}` : "(escolha o que consultar)";
    case "encerrar":
      return b.texto ? corta(b.texto) : "Encerra o atendimento";
  }
}

/**
 * Arruma o desenho em camadas a partir do Início (cada caminho uma linha abaixo), na ordem das saídas.
 * Blocos soltos vão para a última linha. Usado pelos modelos e pelo botão "Organizar" do editor.
 */
export function organizar(fluxo: Fluxo, espaco = { x: 300, y: 240 }): Fluxo {
  const porId = new Map(fluxo.blocos.map((b) => [b.id, b]));
  const nivel = new Map<string, number>();
  const ordem: string[] = [];
  const inicio = fluxo.blocos.find((b) => b.tipo === "inicio");
  const fila: string[] = inicio ? [inicio.id] : [];
  if (inicio) nivel.set(inicio.id, 0);
  while (fila.length) {
    const id = fila.shift()!;
    ordem.push(id);
    for (const s of saidas(porId.get(id)!)) {
      if (s.destino && porId.has(s.destino) && !nivel.has(s.destino)) {
        nivel.set(s.destino, nivel.get(id)! + 1);
        fila.push(s.destino);
      }
    }
  }
  const ultimo = Math.max(-1, ...nivel.values()) + 1;
  for (const b of fluxo.blocos) {
    if (nivel.has(b.id)) continue;
    nivel.set(b.id, ultimo);
    ordem.push(b.id);
  }
  const porNivel = new Map<number, number>();
  const pos = new Map<string, { x: number; y: number }>();
  for (const id of ordem) {
    const n = nivel.get(id)!;
    const i = porNivel.get(n) ?? 0;
    porNivel.set(n, i + 1);
    pos.set(id, { x: i * espaco.x, y: n * espaco.y });
  }
  return { ...fluxo, blocos: fluxo.blocos.map((b) => ({ ...b, posicao: pos.get(b.id) })) };
}
