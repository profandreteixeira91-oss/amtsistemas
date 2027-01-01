// AMT Assist — formato do fluxo de atendimento e a validação antes de publicar (funções puras).
// O fluxo é guardado em `atd_fluxos.rascunho` / `publicado` (jsonb). As ligações ficam nos próprios blocos
// (`proximo`, opções do menu, regras da condição); o editor só desenha essas ligações como setas.
import { z } from "zod";

const id = z.string().min(1).max(64);
const ligacao = id.optional();
const posicao = z.object({ x: z.number(), y: z.number() }).optional();
const texto = z.string().max(4000);

const blocoBase = { id, posicao, titulo: z.string().max(80).optional() };

export const GATILHOS = ["qualquer", "primeira", "palavra"] as const;
export const VALIDACOES = ["texto", "numero", "data", "telefone", "email"] as const;
export const OPERADORES = ["igual", "contem", "existe", "nao_existe", "maior", "menor"] as const;

const inicio = z.object({
  ...blocoBase,
  tipo: z.literal("inicio"),
  gatilho: z.enum(GATILHOS),
  /** Para o gatilho "palavra": qualquer uma delas abre este fluxo. */
  palavras: z.array(z.string().min(1).max(60)).max(30).default([]),
  proximo: ligacao,
});

const mensagem = z.object({
  ...blocoBase,
  tipo: z.literal("mensagem"),
  texto: texto.default(""),
  midia: z
    .object({
      tipo: z.enum(["imagem", "documento", "audio", "video"]),
      url: z.string().url().max(2000),
      nome: z.string().max(120).optional(),
    })
    .optional(),
  localizacao: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      nome: z.string().max(120).optional(),
      endereco: z.string().max(300).optional(),
    })
    .optional(),
  proximo: ligacao,
});

const nomeVariavel = z
  .string()
  .regex(/^[a-z_][a-z0-9_]{0,39}$/, "use letras minúsculas, números e _");

/**
 * PIX na chave da empresa (configurada uma vez em atd_config.pix): manda o QR Code, o copia e cola e/ou a chave.
 * O valor é fixo, vem de uma variável (ex.: a resposta de uma Pergunta) ou fica em aberto para quem paga digitar.
 */
const pix = z.object({
  ...blocoBase,
  tipo: z.literal("pix"),
  texto: texto.default("Para pagar, é só usar o PIX abaixo 👇"),
  valor: z
    .discriminatedUnion("tipo", [
      z.object({ tipo: z.literal("aberto") }),
      z.object({ tipo: z.literal("fixo"), centavos: z.number().int().min(1).max(100_000_000) }),
      z.object({ tipo: z.literal("variavel"), nome: nomeVariavel }),
    ])
    .default({ tipo: "aberto" }),
  /** Aparece para quem paga em parte dos bancos. */
  descricao: z.string().max(40).optional(),
  enviarQr: z.boolean().default(true),
  enviarCopiaECola: z.boolean().default(true),
  enviarChave: z.boolean().default(true),
  /** Mensagem depois do PIX (ex.: "Depois de pagar, mande o comprovante aqui"). */
  textoDepois: texto.optional(),
  proximo: ligacao,
});

const opcaoMenu = z.object({
  id,
  rotulo: z.string().min(1).max(60),
  /** Outras palavras que escolhem esta opção (além do número e do rótulo). */
  palavras: z.array(z.string().min(1).max(60)).max(20).default([]),
  proximo: ligacao,
});

const menu = z.object({
  ...blocoBase,
  tipo: z.literal("menu"),
  texto: texto.min(1),
  opcoes: z.array(opcaoMenu).min(1).max(12),
  /** Resposta que não bate com nenhuma opção. */
  textoInvalido: z
    .string()
    .max(500)
    .default("Não entendi 🙂 Responda com o número de uma das opções:"),
  /** Depois de N respostas inválidas seguidas vai para `proximoInvalido` (ou para um atendente, se não houver). */
  tentativas: z.number().int().min(1).max(5).default(3),
  proximoInvalido: ligacao,
});

const pergunta = z.object({
  ...blocoBase,
  tipo: z.literal("pergunta"),
  texto: texto.min(1),
  variavel: nomeVariavel,
  validacao: z.enum(VALIDACOES).default("texto"),
  textoInvalido: z.string().max(500).optional(),
  tentativas: z.number().int().min(1).max(5).default(3),
  proximo: ligacao,
  proximoInvalido: ligacao,
});

const regra = z.object({
  id,
  campo: z.discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("variavel"), nome: z.string().min(1).max(40) }),
    z.object({ tipo: z.literal("etiqueta") }),
    z.object({ tipo: z.literal("dia_semana") }),
  ]),
  operador: z.enum(OPERADORES),
  /** Para dia_semana: "0".."6" separados por vírgula (0 = domingo). */
  valor: z.string().max(200).default(""),
  proximo: ligacao,
});

const condicao = z.object({
  ...blocoBase,
  tipo: z.literal("condicao"),
  regras: z.array(regra).min(1).max(10),
  senao: ligacao,
});

const horario = z.object({
  ...blocoBase,
  tipo: z.literal("horario"),
  aberto: ligacao,
  fechado: ligacao,
});

const transferir = z.object({
  ...blocoBase,
  tipo: z.literal("transferir"),
  texto: texto.default(
    "Já chamei alguém da equipe para continuar com você. Aguarde um pouquinho 🙂",
  ),
  textoForaHorario: texto.optional(),
});

const etiqueta = z.object({
  ...blocoBase,
  tipo: z.literal("etiqueta"),
  adicionar: z.array(z.string().min(1).max(40)).max(10).default([]),
  remover: z.array(z.string().min(1).max(40)).max(10).default([]),
  nota: z.string().max(500).optional(),
  proximo: ligacao,
});

const irPara = z.object({
  ...blocoBase,
  tipo: z.literal("ir_para"),
  /** Bloco deste fluxo, ou o início de outro fluxo da empresa. */
  destino: z.discriminatedUnion("tipo", [
    // "" = ainda não escolhido no editor (a validação barra a publicação).
    z.object({ tipo: z.literal("bloco"), bloco: z.string().max(64) }),
    z.object({ tipo: z.literal("fluxo"), fluxo: z.string().min(1).max(64) }),
  ]),
});

/**
 * Consulta aos dados do sistema que usa o pacote (ex.: mensalidade do aluno, grade de horários). O sistema entrega as
 * fontes que tem (`Contexto.consultar`) e monta as mensagens com os dados de verdade; o fluxo só diz qual fonte e para
 * onde seguir. Sem cadastro / nada encontrado: se o caminho não estiver ligado, segue pelo `proximo`.
 */
const consulta = z.object({
  ...blocoBase,
  tipo: z.literal("consulta"),
  fonte: z.string().max(40).default(""),
  proximo: ligacao,
  vazio: ligacao,
  semCadastro: ligacao,
});

const encerrar = z.object({
  ...blocoBase,
  tipo: z.literal("encerrar"),
  texto: texto.optional(),
});

export const blocoSchema = z.discriminatedUnion("tipo", [
  inicio,
  mensagem,
  pix,
  menu,
  pergunta,
  condicao,
  horario,
  transferir,
  etiqueta,
  irPara,
  consulta,
  encerrar,
]);

export const fluxoSchema = z.object({
  versao: z.literal(1).default(1),
  blocos: z.array(blocoSchema).max(300),
});

export type Bloco = z.infer<typeof blocoSchema>;
export type TipoBloco = Bloco["tipo"];
export type BlocoDe<T extends TipoBloco> = Extract<Bloco, { tipo: T }>;
export type Fluxo = z.infer<typeof fluxoSchema>;

export const NOMES_BLOCOS: Record<TipoBloco, string> = {
  inicio: "Início",
  mensagem: "Mensagem",
  pix: "PIX",
  menu: "Menu",
  pergunta: "Pergunta",
  condicao: "Condição",
  horario: "Horário de atendimento",
  transferir: "Transferir para atendente",
  etiqueta: "Etiqueta / anotação",
  ir_para: "Ir para",
  consulta: "Consulta ao sistema",
  encerrar: "Encerrar",
};

/** Todas as ligações de saída do bloco (com o nome da saída, para as mensagens da validação e o editor). */
export function saidasDoBloco(b: Bloco): { saida: string; destino: string | undefined }[] {
  switch (b.tipo) {
    case "inicio":
    case "mensagem":
    case "pix":
    case "etiqueta":
      return [{ saida: "próximo", destino: b.proximo }];
    case "pergunta":
      return [
        { saida: "resposta válida", destino: b.proximo },
        ...(b.proximoInvalido
          ? [{ saida: "respostas inválidas", destino: b.proximoInvalido }]
          : []),
      ];
    case "menu":
      return [
        ...b.opcoes.map((o, i) => ({ saida: `opção ${i + 1} (${o.rotulo})`, destino: o.proximo })),
        ...(b.proximoInvalido
          ? [{ saida: "respostas inválidas", destino: b.proximoInvalido }]
          : []),
      ];
    case "condicao":
      return [
        ...b.regras.map((r, i) => ({ saida: `regra ${i + 1}`, destino: r.proximo })),
        { saida: "senão", destino: b.senao },
      ];
    case "horario":
      return [
        { saida: "aberto", destino: b.aberto },
        { saida: "fechado", destino: b.fechado },
      ];
    case "ir_para":
      return b.destino.tipo === "bloco" ? [{ saida: "destino", destino: b.destino.bloco }] : [];
    case "consulta":
      return [
        { saida: "respondeu", destino: b.proximo },
        ...(b.vazio ? [{ saida: "nada encontrado", destino: b.vazio }] : []),
        ...(b.semCadastro ? [{ saida: "sem cadastro", destino: b.semCadastro }] : []),
      ];
    case "transferir":
    case "encerrar":
      return [];
  }
}

/** Variáveis que o motor preenche sozinho em todo texto ({nome}, {empresa}, {horario}). */
export const VARIAVEIS_RESERVADAS: readonly string[] = ["nome", "empresa", "horario"];

export type Problema = { nivel: "erro" | "aviso"; bloco?: string; mensagem: string };

/**
 * Confere o fluxo antes de publicar. Erro impede publicar; aviso só alerta.
 * `fluxosDaEmpresa`: ids dos outros fluxos, para conferir os "Ir para" que abrem outro fluxo.
 * `pixConfigurado`: a empresa já salvou a chave PIX (sem ela o bloco PIX não publica).
 * `fontes`: fontes de Consulta que o sistema oferece (sem a lista, o bloco Consulta não publica).
 */
export type OpcoesValidacao = { pixConfigurado?: boolean; fontes?: readonly string[] };

export function validarFluxo(
  fluxo: Fluxo,
  fluxosDaEmpresa: readonly string[] = [],
  opcoes: OpcoesValidacao = {},
): Problema[] {
  const problemas: Problema[] = [];
  const porId = new Map<string, Bloco>();
  const nome = (b: Bloco) => b.titulo?.trim() || NOMES_BLOCOS[b.tipo];

  for (const b of fluxo.blocos) {
    if (porId.has(b.id))
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `Há dois blocos com o mesmo id (${b.id}).`,
      });
    porId.set(b.id, b);
  }

  const inicios = fluxo.blocos.filter((b): b is BlocoDe<"inicio"> => b.tipo === "inicio");
  if (inicios.length === 0)
    problemas.push({ nivel: "erro", mensagem: "O fluxo precisa de um bloco Início." });
  if (inicios.length > 1)
    problemas.push({ nivel: "erro", mensagem: "O fluxo só pode ter um bloco Início." });
  for (const i of inicios) {
    if (i.gatilho === "palavra" && i.palavras.length === 0) {
      problemas.push({
        nivel: "erro",
        bloco: i.id,
        mensagem: "Início por palavra-chave precisa de pelo menos uma palavra.",
      });
    }
  }

  for (const b of fluxo.blocos) {
    for (const s of saidasDoBloco(b)) {
      if (s.destino && !porId.has(s.destino)) {
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: a saída "${s.saida}" aponta para um bloco que não existe.`,
        });
      }
    }
    if (b.tipo === "menu") {
      b.opcoes.forEach((o, i) => {
        if (!o.proximo)
          problemas.push({
            nivel: "erro",
            bloco: b.id,
            mensagem: `${nome(b)}: a opção ${i + 1} (${o.rotulo}) não está ligada a nada.`,
          });
      });
      const rotulos = b.opcoes.map((o) => o.rotulo.trim().toLowerCase());
      if (new Set(rotulos).size !== rotulos.length) {
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: há opções com o mesmo texto.`,
        });
      }
    }
    if (b.tipo === "pergunta" && VARIAVEIS_RESERVADAS.includes(b.variavel)) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: “${b.variavel}” já é usado pelo sistema; guarde a resposta com outro nome.`,
      });
    }
    if (b.tipo === "pergunta" && !b.proximo) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: ligue a resposta a um próximo passo.`,
      });
    }
    if (b.tipo === "condicao") {
      b.regras.forEach((r, i) => {
        if (!r.proximo)
          problemas.push({
            nivel: "erro",
            bloco: b.id,
            mensagem: `${nome(b)}: a regra ${i + 1} não está ligada a nada.`,
          });
      });
      if (!b.senao)
        problemas.push({
          nivel: "aviso",
          bloco: b.id,
          mensagem: `${nome(b)}: sem o caminho "senão", o atendimento termina quando nenhuma regra servir.`,
        });
    }
    if (b.tipo === "horario" && (!b.aberto || !b.fechado)) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: ligue os dois caminhos (aberto e fechado).`,
      });
    }
    if (b.tipo === "ir_para" && b.destino.tipo === "bloco" && !b.destino.bloco) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: escolha para qual bloco ir.`,
      });
    }
    if (
      b.tipo === "ir_para" &&
      b.destino.tipo === "fluxo" &&
      !fluxosDaEmpresa.includes(b.destino.fluxo)
    ) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: o fluxo de destino não existe mais.`,
      });
    }
    if (b.tipo === "mensagem" && !b.texto.trim() && !b.midia && !b.localizacao) {
      problemas.push({
        nivel: "erro",
        bloco: b.id,
        mensagem: `${nome(b)}: a mensagem está vazia.`,
      });
    }
    if (b.tipo === "pix") {
      if (!opcoes.pixConfigurado)
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: cadastre a chave PIX da empresa antes de publicar.`,
        });
      if (!b.enviarQr && !b.enviarCopiaECola && !b.enviarChave)
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: escolha o que enviar (QR Code, copia e cola ou chave).`,
        });
      const valor = b.valor;
      if (
        valor.tipo === "variavel" &&
        !fluxo.blocos.some((x) => x.tipo === "pergunta" && x.variavel === valor.nome)
      )
        problemas.push({
          nivel: "aviso",
          bloco: b.id,
          mensagem: `${nome(b)}: nenhuma Pergunta deste fluxo guarda {${valor.nome}}; sem ela o valor fica em aberto.`,
        });
    }
    if (b.tipo === "consulta") {
      if (!b.fonte)
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: escolha o que consultar.`,
        });
      else if (!opcoes.fontes?.includes(b.fonte))
        problemas.push({
          nivel: "erro",
          bloco: b.id,
          mensagem: `${nome(b)}: esta consulta não está disponível aqui.`,
        });
    }
    if (
      (b.tipo === "mensagem" || b.tipo === "pix" || b.tipo === "etiqueta" || b.tipo === "consulta") &&
      !b.proximo
    ) {
      problemas.push({
        nivel: "aviso",
        bloco: b.id,
        mensagem: `${nome(b)}: o atendimento termina aqui (sem próximo passo).`,
      });
    }
  }

  // Blocos que o início não alcança.
  if (inicios.length === 1) {
    const alcancados = new Set<string>();
    const fila = [inicios[0].id];
    while (fila.length) {
      const atual = fila.pop()!;
      if (alcancados.has(atual)) continue;
      alcancados.add(atual);
      const b = porId.get(atual);
      if (!b) continue;
      for (const s of saidasDoBloco(b)) if (s.destino) fila.push(s.destino);
    }
    for (const b of fluxo.blocos) {
      if (!alcancados.has(b.id))
        problemas.push({
          nivel: "aviso",
          bloco: b.id,
          mensagem: `${nome(b)}: este bloco está solto (nenhum caminho chega nele).`,
        });
    }
    if (!inicios[0].proximo)
      problemas.push({
        nivel: "erro",
        bloco: inicios[0].id,
        mensagem: "Ligue o Início ao primeiro passo do atendimento.",
      });
  }

  return problemas;
}

export function podePublicar(problemas: readonly Problema[]): boolean {
  return !problemas.some((p) => p.nivel === "erro");
}

// ============ RASCUNHO ============
// O rascunho é salvo como está (o dono pode deixar um campo vazio e voltar depois); a conferência completa,
// com o formato de cada bloco, acontece antes de publicar.

export const rascunhoSchema = z.object({
  versao: z.literal(1).default(1),
  blocos: z.array(z.object({ id, tipo: z.string() }).passthrough()).max(300),
});

const NOMES_CAMPOS: Record<string, string> = {
  texto: "o texto",
  rotulo: "o texto da opção",
  opcoes: "as opções",
  variavel: "o nome da resposta",
  palavras: "as palavras-chave",
  url: "o arquivo",
  centavos: "o valor",
  nome: "o nome",
  valor: "o valor",
  regras: "as regras",
  fonte: "o que consultar",
  latitude: "a localização",
  longitude: "a localização",
};

/** Rascunho → fluxo pronto para publicar, ou a lista do que falta (erros por bloco, como no validarFluxo). */
export function conferirRascunho(
  rascunho: unknown,
  fluxosDaEmpresa: readonly string[] = [],
  opcoes: OpcoesValidacao = {},
): { fluxo: Fluxo | null; problemas: Problema[] } {
  const r = fluxoSchema.safeParse(rascunho);
  if (r.success) return { fluxo: r.data, problemas: validarFluxo(r.data, fluxosDaEmpresa, opcoes) };
  const blocos = (rascunho as { blocos?: { id?: unknown; tipo?: unknown }[] } | null)?.blocos;
  const vistos = new Set<string>();
  const problemas: Problema[] = [];
  for (const issue of r.error.issues) {
    const [raiz, indice] = issue.path;
    const bloco = raiz === "blocos" && typeof indice === "number" ? blocos?.[indice] : undefined;
    const blocoId = typeof bloco?.id === "string" ? bloco.id : undefined;
    const tipo = typeof bloco?.tipo === "string" ? (bloco.tipo as TipoBloco) : undefined;
    const campo = [...issue.path].reverse().find((p): p is string => typeof p === "string");
    const chave = `${blocoId}:${campo}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const nomeBloco = (tipo && NOMES_BLOCOS[tipo]) || "Bloco";
    const oque = (campo && NOMES_CAMPOS[campo]) || "os campos";
    problemas.push({ nivel: "erro", bloco: blocoId, mensagem: `${nomeBloco}: confira ${oque}.` });
  }
  return { fluxo: null, problemas };
}
