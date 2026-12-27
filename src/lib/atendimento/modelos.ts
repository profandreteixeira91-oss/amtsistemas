// AMT Atende — modelos prontos por tipo de negócio (decisão do dono: pousada, passeio, restaurante, comércio).
// Função pura: dados da empresa → fluxo completo e já ligado, que o dono ajusta no editor. Informação que o dono não
// preencheu fica de fora do texto (nunca vai "[preencha aqui]" para o cliente).
// Depois do PIX o atendimento sempre passa para a equipe: o comprovante que o cliente manda chega numa conversa
// com gente, e não reabre o menu.
import { z } from "zod";
import type { Bloco, BlocoDe, Fluxo, TipoBloco } from "./fluxo.ts";
import { novoBloco, organizar } from "./grafo.ts";

export const SEGMENTOS_MODELO = ["pousada", "passeio", "restaurante", "comercio"] as const;
export type SegmentoModelo = (typeof SEGMENTOS_MODELO)[number];

export const NOMES_MODELO: Record<SegmentoModelo, { titulo: string; resumo: string }> = {
  pousada: {
    titulo: "Pousada / hospedagem",
    resumo:
      "Reserva (datas e hóspedes), valores, check-in e check-out, como chegar e sinal por PIX.",
  },
  passeio: {
    titulo: "Passeio / receptivo",
    resumo:
      "Passeios e valores, reserva (passeio, data e pessoas), ponto de encontro, o que levar e PIX.",
  },
  restaurante: {
    titulo: "Restaurante",
    resumo: "Cardápio, reserva de mesa, pedido para entrega, horário e endereço e PIX.",
  },
  comercio: {
    titulo: "Comércio e serviços",
    resumo: "Produtos e serviços, orçamento ou pedido, horário e endereço e PIX.",
  },
};

const curto = (max: number) => z.string().trim().max(max).optional();

export const dadosModeloSchema = z.object({
  /** Ex.: "Todos os dias, das 8h às 18h". */
  horario: curto(200),
  endereco: curto(300),
  /** Link do Google Maps ou do site com o mapa. */
  mapa: curto(300),
  instagram: curto(60),
  /** Cardápio, tabela de preços ou catálogo já enviado para o bucket (imagem ou PDF). */
  catalogo: z
    .object({
      tipo: z.enum(["imagem", "documento"]),
      url: z.string().url().max(2000),
      nome: z.string().max(120).optional(),
    })
    .optional(),
  /** Lista livre dos passeios, acomodações ou serviços (vai na mensagem de valores). */
  lista: curto(1500),
  usarPix: z.boolean().default(false),
  // pousada
  checkin: curto(40),
  checkout: curto(40),
  // passeio
  pontoEncontro: curto(300),
  oQueLevar: curto(300),
  // restaurante
  delivery: z.boolean().default(false),
});
export type DadosModelo = z.input<typeof dadosModeloSchema>;

/** Junta as linhas que existem (o que o dono não preencheu some). */
function linhas(...partes: (string | false | undefined | null)[]): string {
  return partes.filter((p): p is string => !!p && !!p.trim()).join("\n");
}

function instagram(arroba: string | undefined): string | undefined {
  const a = arroba?.replace(/^@+/, "").trim();
  return a ? `📸 Instagram: @${a}` : undefined;
}

type Montagem = { blocos: Bloco[] };

function por<T extends TipoBloco>(
  m: Montagem,
  tipo: T,
  id: string,
  campos: Partial<BlocoDe<T>> = {},
): string {
  m.blocos.push({ ...(novoBloco(tipo, id, { x: 0, y: 0 }) as BlocoDe<T>), ...campos } as Bloco);
  return id;
}

type Opcao = { rotulo: string; proximo: string; palavras?: string[] };

function menu(m: Montagem, id: string, texto: string, opcoes: Opcao[]) {
  por(m, "menu", id, {
    texto,
    opcoes: opcoes.map((o, i) => ({
      id: `o${i + 1}`,
      rotulo: o.rotulo,
      palavras: o.palavras ?? [],
      proximo: o.proximo,
    })),
  });
}

/** Partes comuns a todos os modelos: boas-vindas, "mais alguma coisa?", equipe, encerrar e o PIX. */
function base(m: Montagem, d: z.output<typeof dadosModeloSchema>) {
  por(m, "inicio", "inicio", { gatilho: "qualquer", proximo: "boas_vindas" });
  por(m, "mensagem", "boas_vindas", {
    titulo: "Boas-vindas",
    texto:
      "Olá, {nome}! 😊 Seja bem-vindo(a) à {empresa}.\nSou o atendimento automático e vou te ajudar por aqui.",
    proximo: "menu_principal",
  });
  por(m, "transferir", "equipe", {
    titulo: "Falar com a equipe",
    texto: "Certo! Já chamei alguém da equipe para continuar com você. Aguarde um pouquinho 🙂",
    textoForaHorario: linhas(
      "Recebemos sua mensagem! No momento estamos fora do horário de atendimento.",
      d.horario && `Nosso horário: ${d.horario}.`,
      "Assim que a equipe voltar, responde você por aqui 🙂",
    ),
  });
  por(m, "encerrar", "fim", {
    texto: "Obrigado pelo contato, {nome}! Quando precisar, é só chamar 👋",
  });
  menu(m, "menu_mais", "Posso ajudar em mais alguma coisa? Responda com o número:", [
    { rotulo: "Voltar ao menu principal", proximo: "menu_principal", palavras: ["menu", "voltar"] },
    {
      rotulo: "Falar com a equipe",
      proximo: "equipe",
      palavras: ["atendente", "pessoa", "humano"],
    },
    { rotulo: "Era só isso, obrigado", proximo: "fim", palavras: ["só isso", "obrigado", "nada"] },
  ]);
  if (d.usarPix) {
    por(m, "pix", "pix", {
      titulo: "Pagamento por PIX",
      texto: "Para pagar, é só usar o PIX abaixo 👇",
      valor: { tipo: "aberto" },
      textoDepois: "Depois de pagar, mande o comprovante aqui que a equipe confirma 🙂",
      proximo: "etiqueta_pagamento",
    });
    por(m, "etiqueta", "etiqueta_pagamento", {
      adicionar: ["pagamento"],
      nota: "Cliente pediu o PIX.",
      proximo: "aguarda_comprovante",
    });
    por(m, "transferir", "aguarda_comprovante", {
      titulo: "Equipe confere o pagamento",
      texto: "Assim que o comprovante chegar, alguém da equipe confirma por aqui.",
    });
  }
}

function infoLocal(
  m: Montagem,
  d: z.output<typeof dadosModeloSchema>,
  id: string,
  titulo: string,
  extra?: string,
) {
  por(m, "mensagem", id, {
    titulo,
    texto:
      linhas(
        d.horario && `🕒 Horário: ${d.horario}`,
        d.endereco && `📍 Endereço: ${d.endereco}`,
        d.mapa && `🗺️ Como chegar: ${d.mapa}`,
        extra,
        instagram(d.instagram),
      ) || "Fale com a equipe para saber o horário e o endereço 🙂",
    proximo: "menu_mais",
  });
}

function catalogo(
  m: Montagem,
  d: z.output<typeof dadosModeloSchema>,
  id: string,
  titulo: string,
  texto: string,
  proximo: string,
) {
  por(m, "mensagem", id, {
    titulo,
    texto: linhas(texto, d.lista),
    midia: d.catalogo,
    proximo,
  });
}

function pousada(m: Montagem, d: z.output<typeof dadosModeloSchema>) {
  menu(m, "menu_principal", "Como posso ajudar? Responda com o número da opção:", [
    {
      rotulo: "Fazer uma reserva",
      proximo: "datas",
      palavras: ["reserva", "reservar", "disponibilidade", "vaga"],
    },
    {
      rotulo: "Valores e acomodações",
      proximo: "valores",
      palavras: ["valor", "preço", "diária", "quarto", "suíte"],
    },
    {
      rotulo: "Check-in, check-out e regras",
      proximo: "regras",
      palavras: ["check-in", "checkin", "horário", "pet"],
    },
    {
      rotulo: "Como chegar",
      proximo: "como_chegar",
      palavras: ["endereço", "localização", "chegar", "mapa"],
    },
    ...(d.usarPix
      ? [{ rotulo: "Pagar o sinal por PIX", proximo: "pix", palavras: ["pix", "pagar", "sinal"] }]
      : []),
    {
      rotulo: "Falar com a equipe",
      proximo: "equipe",
      palavras: ["atendente", "pessoa", "humano"],
    },
  ]);
  por(m, "pergunta", "datas", {
    titulo: "Datas",
    texto: "Que ótimo! 😊 Para quais datas? Me diga a entrada e a saída (ex.: 10/01 a 13/01).",
    variavel: "datas",
    validacao: "texto",
    proximo: "hospedes",
  });
  por(m, "pergunta", "hospedes", {
    titulo: "Hóspedes",
    texto: "Quantas pessoas? Se tiver criança, me diga a idade também.",
    variavel: "hospedes",
    validacao: "texto",
    proximo: "etiqueta_reserva",
  });
  por(m, "etiqueta", "etiqueta_reserva", {
    adicionar: ["reserva"],
    nota: "Pedido de reserva: {datas} · {hospedes}",
    proximo: "equipe_reserva",
  });
  por(m, "transferir", "equipe_reserva", {
    titulo: "Equipe responde a reserva",
    texto:
      "Obrigado, {nome}! Já passei para a equipe: {datas}, {hospedes}. Em instantes respondemos com a disponibilidade e os valores 🙂",
    textoForaHorario: linhas(
      "Obrigado, {nome}! Anotei seu pedido: {datas}, {hospedes}.",
      "Estamos fora do horário agora, mas a equipe responde com a disponibilidade e os valores assim que voltar.",
      d.horario && `Nosso horário: ${d.horario}.`,
    ),
  });
  catalogo(
    m,
    d,
    "valores",
    "Valores",
    "Os valores mudam conforme a data e a acomodação. Para saber o valor certinho, faça um pedido de reserva com as datas 😉",
    "menu_valores",
  );
  menu(m, "menu_valores", "Quer ver a disponibilidade para as suas datas?", [
    { rotulo: "Sim, quero reservar", proximo: "datas", palavras: ["sim", "quero", "reservar"] },
    {
      rotulo: "Voltar ao menu principal",
      proximo: "menu_principal",
      palavras: ["menu", "voltar", "não"],
    },
  ]);
  por(m, "mensagem", "regras", {
    titulo: "Check-in e check-out",
    texto: linhas(
      d.checkin && `🛎️ Check-in: a partir das ${d.checkin}`,
      d.checkout && `🧳 Check-out: até as ${d.checkout}`,
      "Para outras dúvidas (pets, crianças, estacionamento), fale com a equipe 🙂",
    ),
    proximo: "menu_mais",
  });
  infoLocal(m, d, "como_chegar", "Como chegar");
}

function passeio(m: Montagem, d: z.output<typeof dadosModeloSchema>) {
  menu(m, "menu_principal", "Como posso ajudar? Responda com o número da opção:", [
    {
      rotulo: "Passeios e valores",
      proximo: "passeios",
      palavras: ["passeio", "valor", "preço", "roteiro"],
    },
    {
      rotulo: "Reservar um passeio",
      proximo: "qual_passeio",
      palavras: ["reserva", "reservar", "vaga"],
    },
    {
      rotulo: "Ponto de encontro e o que levar",
      proximo: "encontro",
      palavras: ["encontro", "levar", "saída"],
    },
    ...(d.usarPix
      ? [{ rotulo: "Pagar por PIX", proximo: "pix", palavras: ["pix", "pagar", "sinal"] }]
      : []),
    {
      rotulo: "Falar com a equipe",
      proximo: "equipe",
      palavras: ["atendente", "pessoa", "humano"],
    },
  ]);
  catalogo(
    m,
    d,
    "passeios",
    "Passeios",
    "Estes são os nossos passeios 🌊 Os horários de saída dependem da maré, por isso confirmamos na reserva.",
    "menu_passeios",
  );
  menu(m, "menu_passeios", "Quer reservar?", [
    {
      rotulo: "Sim, quero reservar",
      proximo: "qual_passeio",
      palavras: ["sim", "quero", "reservar"],
    },
    {
      rotulo: "Voltar ao menu principal",
      proximo: "menu_principal",
      palavras: ["menu", "voltar", "não"],
    },
  ]);
  por(m, "pergunta", "qual_passeio", {
    titulo: "Qual passeio",
    texto: "Qual passeio você quer fazer?",
    variavel: "passeio",
    validacao: "texto",
    proximo: "data_passeio",
  });
  por(m, "pergunta", "data_passeio", {
    titulo: "Data",
    texto: "Para qual dia? (ex.: 15/01)",
    variavel: "data",
    validacao: "data",
    proximo: "pessoas",
  });
  por(m, "pergunta", "pessoas", {
    titulo: "Pessoas",
    texto: "Quantas pessoas vão? (só o número)",
    variavel: "pessoas",
    validacao: "numero",
    proximo: "etiqueta_reserva",
  });
  por(m, "etiqueta", "etiqueta_reserva", {
    adicionar: ["reserva"],
    nota: "Reserva: {passeio} · {data} · {pessoas} pessoa(s)",
    proximo: "equipe_reserva",
  });
  por(m, "transferir", "equipe_reserva", {
    titulo: "Equipe confirma a reserva",
    texto:
      "Anotado, {nome}! {passeio} no dia {data}, para {pessoas} pessoa(s). A equipe confirma o horário de saída (conforme a maré) e o valor em instantes 🙂",
    textoForaHorario: linhas(
      "Anotado, {nome}! {passeio} no dia {data}, para {pessoas} pessoa(s).",
      "Estamos fora do horário agora; a equipe confirma o horário e o valor assim que voltar.",
      d.horario && `Nosso horário: ${d.horario}.`,
    ),
  });
  por(m, "mensagem", "encontro", {
    titulo: "Ponto de encontro",
    texto: linhas(
      d.pontoEncontro && `📍 Ponto de encontro: ${d.pontoEncontro}`,
      d.mapa && `🗺️ Mapa: ${d.mapa}`,
      d.oQueLevar && `🎒 O que levar: ${d.oQueLevar}`,
      !d.pontoEncontro &&
        !d.oQueLevar &&
        "Na confirmação da reserva enviamos o ponto de encontro e o que levar 🙂",
    ),
    proximo: "menu_mais",
  });
}

function restaurante(m: Montagem, d: z.output<typeof dadosModeloSchema>) {
  menu(m, "menu_principal", "Como posso ajudar? Responda com o número da opção:", [
    {
      rotulo: "Ver o cardápio",
      proximo: "cardapio",
      palavras: ["cardápio", "cardapio", "menu de pratos", "preço"],
    },
    {
      rotulo: "Reservar uma mesa",
      proximo: "data_mesa",
      palavras: ["reserva", "reservar", "mesa"],
    },
    ...(d.delivery
      ? [
          {
            rotulo: "Pedir para entrega",
            proximo: "pedido",
            palavras: ["delivery", "entrega", "pedido"],
          },
        ]
      : []),
    {
      rotulo: "Horário e endereço",
      proximo: "info",
      palavras: ["horário", "endereço", "aberto", "localização"],
    },
    ...(d.usarPix ? [{ rotulo: "Pagar por PIX", proximo: "pix", palavras: ["pix", "pagar"] }] : []),
    {
      rotulo: "Falar com a equipe",
      proximo: "equipe",
      palavras: ["atendente", "pessoa", "humano"],
    },
  ]);
  catalogo(m, d, "cardapio", "Cardápio", "Aqui está o nosso cardápio 😋", "menu_mais");
  por(m, "pergunta", "data_mesa", {
    titulo: "Data da reserva",
    texto: "Para qual dia? (ex.: 20/01)",
    variavel: "data",
    validacao: "data",
    proximo: "hora_mesa",
  });
  por(m, "pergunta", "hora_mesa", {
    titulo: "Horário da reserva",
    texto: "Para que horas?",
    variavel: "hora",
    validacao: "texto",
    proximo: "pessoas_mesa",
  });
  por(m, "pergunta", "pessoas_mesa", {
    titulo: "Pessoas",
    texto: "Para quantas pessoas? (só o número)",
    variavel: "pessoas",
    validacao: "numero",
    proximo: "etiqueta_reserva",
  });
  por(m, "etiqueta", "etiqueta_reserva", {
    adicionar: ["reserva"],
    nota: "Reserva de mesa: {data} às {hora} · {pessoas} pessoa(s)",
    proximo: "equipe_reserva",
  });
  por(m, "transferir", "equipe_reserva", {
    titulo: "Equipe confirma a mesa",
    texto:
      "Anotado, {nome}! Mesa para {pessoas} no dia {data} às {hora}. A equipe confirma por aqui em instantes 🙂",
    textoForaHorario: linhas(
      "Anotado, {nome}! Mesa para {pessoas} no dia {data} às {hora}.",
      "Estamos fora do horário agora; a equipe confirma assim que voltar.",
      d.horario && `Nosso horário: ${d.horario}.`,
    ),
  });
  if (d.delivery) {
    por(m, "pergunta", "pedido", {
      titulo: "Pedido",
      texto: "O que você gostaria de pedir? Pode escrever tudo numa mensagem só 🙂",
      variavel: "pedido",
      validacao: "texto",
      proximo: "endereco_entrega",
    });
    por(m, "pergunta", "endereco_entrega", {
      titulo: "Endereço de entrega",
      texto: "Qual o endereço de entrega? (rua, número e ponto de referência)",
      variavel: "endereco_entrega",
      validacao: "texto",
      proximo: "etiqueta_pedido",
    });
    por(m, "etiqueta", "etiqueta_pedido", {
      adicionar: ["pedido"],
      nota: "Pedido: {pedido} · Entregar em: {endereco_entrega}",
      proximo: "equipe_pedido",
    });
    por(m, "transferir", "equipe_pedido", {
      titulo: "Equipe confirma o pedido",
      texto:
        "Pedido anotado! A equipe confirma o valor com a taxa de entrega e o tempo de preparo em instantes 🙂",
      textoForaHorario: linhas(
        "Pedido anotado! Estamos fora do horário agora; a equipe confirma assim que voltar.",
        d.horario && `Nosso horário: ${d.horario}.`,
      ),
    });
  }
  infoLocal(m, d, "info", "Horário e endereço");
}

function comercio(m: Montagem, d: z.output<typeof dadosModeloSchema>) {
  menu(m, "menu_principal", "Como posso ajudar? Responda com o número da opção:", [
    {
      rotulo: "Produtos e serviços",
      proximo: "catalogo",
      palavras: ["produto", "serviço", "catálogo", "preço"],
    },
    {
      rotulo: "Pedir um orçamento ou fazer um pedido",
      proximo: "orcamento",
      palavras: ["orçamento", "pedido", "comprar"],
    },
    {
      rotulo: "Horário e endereço",
      proximo: "info",
      palavras: ["horário", "endereço", "aberto", "localização"],
    },
    ...(d.usarPix ? [{ rotulo: "Pagar por PIX", proximo: "pix", palavras: ["pix", "pagar"] }] : []),
    {
      rotulo: "Falar com a equipe",
      proximo: "equipe",
      palavras: ["atendente", "pessoa", "humano"],
    },
  ]);
  catalogo(
    m,
    d,
    "catalogo",
    "Produtos e serviços",
    "Veja o que temos para você 👇",
    "menu_catalogo",
  );
  menu(m, "menu_catalogo", "Quer pedir um orçamento?", [
    {
      rotulo: "Sim, quero um orçamento",
      proximo: "orcamento",
      palavras: ["sim", "quero", "orçamento"],
    },
    {
      rotulo: "Voltar ao menu principal",
      proximo: "menu_principal",
      palavras: ["menu", "voltar", "não"],
    },
  ]);
  por(m, "pergunta", "orcamento", {
    titulo: "O que procura",
    texto:
      "Me conta o que você procura (produto, quantidade, serviço…) que eu passo para a equipe.",
    variavel: "pedido",
    validacao: "texto",
    proximo: "etiqueta_orcamento",
  });
  por(m, "etiqueta", "etiqueta_orcamento", {
    adicionar: ["orçamento"],
    nota: "Orçamento: {pedido}",
    proximo: "equipe_orcamento",
  });
  por(m, "transferir", "equipe_orcamento", {
    titulo: "Equipe faz o orçamento",
    texto:
      "Obrigado, {nome}! Já passei para a equipe, que te responde com o orçamento em instantes 🙂",
    textoForaHorario: linhas(
      "Obrigado, {nome}! Anotei o que você procura.",
      "Estamos fora do horário agora; a equipe responde assim que voltar.",
      d.horario && `Nosso horário: ${d.horario}.`,
    ),
  });
  infoLocal(m, d, "info", "Horário e endereço");
}

const MONTADORES: Record<
  SegmentoModelo,
  (m: Montagem, d: z.output<typeof dadosModeloSchema>) => void
> = {
  pousada,
  passeio,
  restaurante,
  comercio,
};

/** Fluxo pronto do modelo, já ligado e organizado no desenho. */
export function montarModelo(segmento: SegmentoModelo, dados: DadosModelo = {}): Fluxo {
  const d = dadosModeloSchema.parse(dados);
  const m: Montagem = { blocos: [] };
  base(m, d);
  MONTADORES[segmento](m, d);
  return organizar({ versao: 1, blocos: m.blocos });
}
