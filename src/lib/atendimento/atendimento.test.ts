// Testes das funções puras do AMT Assist. Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { fluxoSchema, podePublicar, validarFluxo, type Fluxo } from "./fluxo.ts";
import {
  ehSoAgradecimento,
  escolherOpcao,
  proximoPasso,
  validarResposta,
  type Contexto,
  type Estado,
  type FluxoPublicado,
} from "./motor.ts";
import { estaAberto, momentoNoFuso, type GradeHorario } from "./horario.ts";
import { formatarDocumento, validarDocumento } from "./documento.ts";
import { acessoDaAssinatura } from "./assinatura.ts";
import { interpolar, normalizar } from "./texto.ts";

const pousada: Fluxo = fluxoSchema.parse({
  blocos: [
    { id: "ini", tipo: "inicio", gatilho: "qualquer", proximo: "oi" },
    { id: "oi", tipo: "mensagem", texto: "Olá {nome}! Bem-vindo à {empresa}.", proximo: "menu" },
    {
      id: "menu",
      tipo: "menu",
      texto: "Como posso ajudar?",
      opcoes: [
        { id: "o1", rotulo: "Reservas", palavras: ["reservar", "hospedagem"], proximo: "data" },
        { id: "o2", rotulo: "Valores", palavras: ["preço", "diária"], proximo: "precos" },
        { id: "o3", rotulo: "Como chegar", proximo: "mapa" },
      ],
    },
    {
      id: "data",
      tipo: "pergunta",
      texto: "Para qual data?",
      variavel: "data",
      validacao: "data",
      proximo: "pessoas",
    },
    {
      id: "pessoas",
      tipo: "pergunta",
      texto: "Quantas pessoas?",
      variavel: "pessoas",
      validacao: "numero",
      proximo: "tag",
    },
    {
      id: "tag",
      tipo: "etiqueta",
      adicionar: ["reserva"],
      nota: "{pessoas} pessoas em {data}",
      proximo: "equipe",
    },
    {
      id: "equipe",
      tipo: "transferir",
      texto: "Anotado: {data} para {pessoas} pessoas. Já chamo a equipe!",
    },
    { id: "precos", tipo: "mensagem", texto: "Diárias a partir de R$ 400.", proximo: "fim" },
    { id: "fim", tipo: "encerrar", texto: "Qualquer coisa, é só chamar!" },
    {
      id: "mapa",
      tipo: "mensagem",
      texto: "Estamos na praia.",
      localizacao: { latitude: -9.27, longitude: -35.37 },
      proximo: "volta",
    },
    { id: "volta", tipo: "ir_para", destino: { tipo: "bloco", bloco: "menu" } },
  ],
});

const fluxos: FluxoPublicado[] = [{ id: "f1", nome: "Pousada", fluxo: pousada, ativo: true }];
const ctx: Contexto = { fluxos, nomeEmpresa: "Pousada Maré", nomeContato: "Ana Paula" };
const t0 = new Date("2026-12-26T15:00:00Z");
const depois = (min: number) => new Date(t0.getTime() + min * 60_000);
const msg = (texto: string, em = t0, primeira = false) => ({
  texto,
  recebidaEm: em,
  primeiraDoContato: primeira,
});

function conversa(mensagens: string[], c: Contexto = ctx) {
  let estado: Estado | null = null;
  const saidas = [];
  for (const [i, m] of mensagens.entries()) {
    const r = proximoPasso(estado, msg(m, depois(i)), c);
    saidas.push(r.acoes);
    estado = r.estado;
  }
  return { saidas, estado: estado! };
}

test("texto: normaliza e interpola sem deixar {variavel} crua", () => {
  assert.equal(normalizar("  Olá, Preço!! "), "ola preco");
  assert.equal(interpolar("Oi {nome}, tudo bem?", {}), "Oi, tudo bem?");
  assert.equal(interpolar("{empresa} agradece", { empresa: "AMT" }), "AMT agradece");
});

test("motor: primeira mensagem abre o fluxo, cumprimenta pelo primeiro nome e mostra o menu", () => {
  const { saidas, estado } = conversa(["oi"]);
  assert.deepEqual(saidas[0][0], { tipo: "texto", texto: "Olá Ana! Bem-vindo à Pousada Maré." });
  assert.equal(saidas[0][1].tipo, "menu");
  assert.equal(estado.aguardando?.blocoId, "menu");
  assert.equal(estado.status, "robo");
});

test("motor: menu pelo número, pela palavra e com resposta inválida", () => {
  assert.equal(
    escolherOpcao(pousada.blocos[2] as never, "2"),
    (pousada.blocos[2] as { opcoes: unknown[] }).opcoes[1],
  );
  assert.equal(escolherOpcao(pousada.blocos[2] as never, "quanto é a diária?")?.id, "o2");
  assert.equal(escolherOpcao(pousada.blocos[2] as never, "2️⃣")?.id, "o2");
  assert.equal(escolherOpcao(pousada.blocos[2] as never, "reservar e saber o preço"), null); // ambígua

  const { saidas, estado } = conversa(["oi", "banana"]);
  assert.equal(saidas[1][0].tipo, "texto");
  assert.equal(saidas[1][1].tipo, "menu");
  assert.equal(estado.aguardando?.tentativas, 1);
});

test("motor: 3 respostas inválidas no menu passam para a equipe", () => {
  const { saidas, estado } = conversa(["oi", "x", "y", "z"]);
  assert.ok(saidas[3].some((a) => a.tipo === "transferir"));
  assert.equal(estado.status, "humano");
});

test("motor: caminho de reserva guarda as respostas, etiqueta e transfere", () => {
  const { saidas, estado } = conversa(["oi", "1", "dia 15", "15/01", "duas", "2 pessoas"]);
  assert.deepEqual(saidas[2], [
    { tipo: "texto", texto: "Não entendi a data. Pode mandar assim: 15/01 ou 15/01/2027?" },
  ]);
  assert.equal(estado.variaveis.data, "15/01");
  assert.equal(estado.variaveis.pessoas, "2");
  assert.deepEqual(estado.etiquetas, ["reserva"]);
  const ultima = saidas[5];
  assert.deepEqual(
    ultima.find((a) => a.tipo === "etiquetas"),
    { tipo: "etiquetas", adicionar: ["reserva"], remover: [], nota: "2 pessoas em 15/01" },
  );
  assert.ok(
    ultima.some(
      (a) => a.tipo === "texto" && a.texto === "Anotado: 15/01 para 2 pessoas. Já chamo a equipe!",
    ),
  );
  assert.equal(ultima.at(-1)?.tipo, "transferir");
  assert.equal(estado.status, "humano");
});

test("motor: com a equipe na conversa o robô não responde", () => {
  const { estado } = conversa(["oi", "x", "y", "z"]);
  const r = proximoPasso(estado, msg("alô?", depois(10)), ctx);
  assert.deepEqual(r.acoes, []);
});

test("motor: encerrado + 'obrigado' não recomeça; outra pergunta recomeça", () => {
  const { estado } = conversa(["oi", "2"]);
  assert.equal(estado.status, "encerrada");
  assert.deepEqual(proximoPasso(estado, msg("Obrigada!! 🙏", depois(5)), ctx).acoes, []);
  assert.deepEqual(proximoPasso(estado, msg("👍", depois(5)), ctx).acoes, []);
  assert.equal(
    proximoPasso(estado, msg("e para o carnaval?", depois(5)), ctx).acoes[0].tipo,
    "texto",
  );
});

test("motor: localização e 'ir para' voltam ao menu", () => {
  const { saidas, estado } = conversa(["oi", "3"]);
  assert.equal(saidas[1][1].tipo, "localizacao");
  assert.equal(saidas[1][2].tipo, "menu");
  assert.equal(estado.aguardando?.blocoId, "menu");
});

test("motor: conversa parada há mais de 12 h recomeça do início", () => {
  const r1 = proximoPasso(null, msg("oi"), ctx);
  const r2 = proximoPasso(r1.estado, msg("1", depois(13 * 60)), ctx);
  assert.equal(r2.acoes[0].tipo, "texto"); // saudação de novo, não a pergunta da data
  assert.equal(r2.estado.aguardando?.blocoId, "menu");
});

test("motor: palavra-chave abre o fluxo certo; sem fluxo que sirva, fica quieto", () => {
  const cardapio = fluxoSchema.parse({
    blocos: [
      { id: "i", tipo: "inicio", gatilho: "palavra", palavras: ["cardápio"], proximo: "m" },
      { id: "m", tipo: "mensagem", texto: "Segue o cardápio." },
    ],
  });
  const c: Contexto = {
    ...ctx,
    fluxos: [{ id: "f2", nome: "Cardápio", fluxo: cardapio, ativo: true }, ...fluxos],
  };
  assert.deepEqual(proximoPasso(null, msg("me manda o cardapio"), c).acoes, [
    { tipo: "texto", texto: "Segue o cardápio." },
  ]);
  const so: Contexto = {
    ...ctx,
    fluxos: [{ id: "f2", nome: "Cardápio", fluxo: cardapio, ativo: true }],
  };
  assert.deepEqual(proximoPasso(null, msg("bom dia"), so).acoes, []);
});

test("motor: laço sem espera (ir para em círculo) passa para a equipe", () => {
  const laco = fluxoSchema.parse({
    blocos: [
      { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "a" },
      { id: "a", tipo: "ir_para", destino: { tipo: "bloco", bloco: "b" } },
      { id: "b", tipo: "ir_para", destino: { tipo: "bloco", bloco: "a" } },
    ],
  });
  const r = proximoPasso(null, msg("oi"), {
    ...ctx,
    fluxos: [{ id: "l", nome: "L", fluxo: laco, ativo: true }],
  });
  assert.equal(r.acoes.at(-1)?.tipo, "transferir");
  assert.equal(r.estado.status, "humano");
});

test("motor: horário e condição", () => {
  const f = fluxoSchema.parse({
    blocos: [
      { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "h" },
      { id: "h", tipo: "horario", aberto: "c", fechado: "fechado" },
      {
        id: "c",
        tipo: "condicao",
        regras: [
          { id: "r", campo: { tipo: "dia_semana" }, operador: "igual", valor: "6", proximo: "sab" },
        ],
        senao: "semana",
      },
      { id: "sab", tipo: "mensagem", texto: "sábado" },
      { id: "semana", tipo: "mensagem", texto: "semana" },
      { id: "fechado", tipo: "mensagem", texto: "fechado" },
    ],
  });
  const c: Contexto = {
    ...ctx,
    fluxos: [{ id: "h", nome: "H", fluxo: f, ativo: true }],
    horario: { 6: [{ inicio: "09:00", fim: "18:00" }] },
  };
  // 2026-12-26 é sábado; 15:00Z = 12:00 em Brasília
  assert.deepEqual(proximoPasso(null, msg("oi", t0), c).acoes, [
    { tipo: "texto", texto: "sábado" },
  ]);
  assert.deepEqual(proximoPasso(null, msg("oi", new Date("2026-12-26T23:00:00Z")), c).acoes, [
    { tipo: "texto", texto: "fechado" },
  ]);
});

test("motor: não altera o estado recebido", () => {
  const r1 = proximoPasso(null, msg("oi"), ctx);
  const copia = JSON.stringify(r1.estado);
  proximoPasso(r1.estado, msg("1", depois(1)), ctx);
  assert.equal(JSON.stringify(r1.estado), copia);
});

test("validações de resposta", () => {
  assert.equal(validarResposta("data", "31/02"), null);
  assert.equal(validarResposta("data", "29/02"), "29/02");
  assert.equal(validarResposta("data", "5/1/27"), "05/01/2027");
  assert.equal(validarResposta("numero", "umas 3,5"), "3.5");
  assert.equal(validarResposta("telefone", "(82) 99999-0000"), "82999990000");
  assert.equal(validarResposta("email", "Ana@Exemplo.com"), "ana@exemplo.com");
  assert.equal(validarResposta("email", "ana@"), null);
  assert.equal(ehSoAgradecimento("ok, obrigado"), true);
  assert.equal(ehSoAgradecimento("ok, e o preço?"), false);
});

test("validação do fluxo antes de publicar", () => {
  assert.ok(podePublicar(validarFluxo(pousada)));
  const ruim = fluxoSchema.parse({
    blocos: [
      { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "m" },
      {
        id: "m",
        tipo: "menu",
        texto: "Escolha",
        opcoes: [
          { id: "a", rotulo: "A", proximo: "nao-existe" },
          { id: "b", rotulo: "B" },
        ],
      },
      { id: "solto", tipo: "mensagem", texto: "ninguém chega aqui" },
    ],
  });
  const p = validarFluxo(ruim);
  assert.equal(podePublicar(p), false);
  assert.ok(p.some((x) => x.mensagem.includes("não existe")));
  assert.ok(p.some((x) => x.mensagem.includes("opção 2")));
  assert.ok(p.some((x) => x.nivel === "aviso" && x.bloco === "solto"));
  assert.equal(podePublicar(validarFluxo(fluxoSchema.parse({ blocos: [] }))), false);
});

test("horário: fuso de Brasília e intervalo que passa da meia-noite", () => {
  assert.deepEqual(momentoNoFuso(new Date("2026-12-27T02:30:00Z")), {
    dia: 6,
    minuto: 23 * 60 + 30,
  }); // sáb 23:30 em SP
  const bar: GradeHorario = { 6: [{ inicio: "18:00", fim: "02:00" }] };
  assert.equal(estaAberto(bar, new Date("2026-12-27T02:30:00Z")), true); // sáb 23:30
  assert.equal(estaAberto(bar, new Date("2026-12-27T04:30:00Z")), true); // dom 01:30
  assert.equal(estaAberto(bar, new Date("2026-12-27T05:30:00Z")), false); // dom 02:30
  assert.equal(estaAberto({}, t0), true);
});

test("documento: CPF, CNPJ numérico e CNPJ alfanumérico", () => {
  assert.deepEqual(validarDocumento("529.982.247-25"), { tipo: "cpf", numero: "52998224725" });
  assert.equal(validarDocumento("111.111.111-11"), null);
  assert.deepEqual(validarDocumento("11.222.333/0001-81"), {
    tipo: "cnpj",
    numero: "11222333000181",
  });
  assert.equal(validarDocumento("11.222.333/0001-80"), null);
  assert.deepEqual(validarDocumento("12.ABC.345/01DE-35"), {
    tipo: "cnpj",
    numero: "12ABC34501DE35",
  }); // exemplo da Receita
  assert.equal(formatarDocumento("11222333000181"), "11.222.333/0001-81");
});

test("assinatura: teste, em dia, tolerância e bloqueio", () => {
  const agora = new Date("2026-12-26T12:00:00Z");
  const em = (dias: number) => new Date(agora.getTime() + dias * 86400_000).toISOString();
  assert.equal(
    acessoDaAssinatura({ status: "teste", teste_fim: em(14), periodo_fim: null }, agora).dias,
    14,
  );
  assert.equal(
    acessoDaAssinatura(
      { status: "teste", teste_fim: em(2), periodo_fim: null },
      agora,
    ).aviso?.includes("2 dias"),
    true,
  );
  assert.equal(
    acessoDaAssinatura({ status: "teste", teste_fim: em(-1), periodo_fim: null }, agora).liberado,
    false,
  );
  assert.equal(
    acessoDaAssinatura({ status: "ativa", teste_fim: null, periodo_fim: em(10) }, agora).situacao,
    "em_dia",
  );
  const atrasada = acessoDaAssinatura(
    { status: "ativa", teste_fim: null, periodo_fim: em(-1) },
    agora,
  );
  assert.equal(atrasada.liberado, true);
  assert.equal(atrasada.situacao, "atrasada");
  assert.equal(
    acessoDaAssinatura({ status: "ativa", teste_fim: null, periodo_fim: em(-4) }, agora).liberado,
    false,
  );
  // Cancelada: responde até o fim do que já foi pago; depois para.
  const cancelada = acessoDaAssinatura(
    { status: "cancelada", teste_fim: em(-20), periodo_fim: em(5) },
    agora,
  );
  assert.equal(cancelada.liberado, true);
  assert.equal(cancelada.situacao, "encerrando");
  assert.equal(
    acessoDaAssinatura({ status: "cancelada", teste_fim: em(-20), periodo_fim: em(-1) }, agora)
      .liberado,
    false,
  );
  assert.equal(
    acessoDaAssinatura({ status: "suspensa", teste_fim: em(5), periodo_fim: em(5) }, agora)
      .liberado,
    false,
  );
  assert.equal(acessoDaAssinatura(null, agora).liberado, false);
});
