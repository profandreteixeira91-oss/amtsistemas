import { test } from "node:test";
import assert from "node:assert/strict";
import { centavosDeTexto, crc16, gerarPix, normalizarChave, validarConfigPix } from "../src/pix.ts";
import { fluxoSchema, validarFluxo } from "../src/fluxo.ts";
import { proximoPasso, type Contexto } from "../src/motor.ts";

test("pix: exemplo do manual do BR Code (Banco Central) bate, CRC incluso", () => {
  const r = gerarPix({
    tipoChave: "aleatoria",
    chave: "123e4567-e12b-12d1-a456-426655440000",
    nome: "Fulano de Tal",
    cidade: "BRASILIA",
  });
  assert.equal(
    r?.copiaECola,
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D",
  );
  assert.equal(crc16("123456789"), "29B1"); // valor de referência do CRC-16/CCITT-FALSE
});

test("pix: valor, acento, descrição longa e CRC sempre válido", () => {
  const r = gerarPix(
    {
      tipoChave: "telefone",
      chave: "(82) 99999-0000",
      nome: "Pousada Maré Alta dos Milagres",
      cidade: "São Miguel dos Milagres",
    },
    { valorCentavos: 35050, descricao: "Diária de réveillon com café da manhã incluso e transfer" },
  )!;
  assert.match(r.copiaECola, /0114\+5582999990000/);
  assert.match(r.copiaECola, /5406350\.50/);
  assert.match(r.copiaECola, /5925Pousada Mare Alta dos Mil/);
  assert.match(r.copiaECola, /6014Sao Miguel dos62/);
  assert.equal(r.copiaECola.slice(6, 8), "26"); // campo da conta PIX logo depois do 000201
  assert.ok(Number(r.copiaECola.slice(8, 10)) <= 99);
  const semCrc = r.copiaECola.slice(0, -4);
  assert.equal(r.copiaECola.slice(-4), crc16(semCrc));
});

test("pix: chaves e configuração", () => {
  assert.equal(normalizarChave("cpf", "123.456.789-09"), "12345678909");
  assert.equal(normalizarChave("email", " Contato@Pousada.com "), "contato@pousada.com");
  assert.equal(normalizarChave("telefone", "+55 82 3333-4444"), "+558233334444");
  assert.equal(normalizarChave("aleatoria", "nao-e-uuid"), null);
  assert.deepEqual(
    validarConfigPix({ tipoChave: "cpf", chave: "123", nome: "", cidade: "X" }).length,
    3,
  );
  assert.equal(gerarPix({ tipoChave: "cpf", chave: "1", nome: "A", cidade: "B" }), null);
});

test("pix: valor escrito pelo cliente", () => {
  assert.equal(centavosDeTexto("150"), 15000);
  assert.equal(centavosDeTexto("R$ 1.234,56"), 123456);
  assert.equal(centavosDeTexto("1234.5"), 123450);
  assert.equal(centavosDeTexto("1.234"), 123400);
  assert.equal(centavosDeTexto("cento e cinquenta"), null);
  assert.equal(centavosDeTexto("0"), null);
});

const fluxoPix = fluxoSchema.parse({
  blocos: [
    { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "q" },
    {
      id: "q",
      tipo: "pergunta",
      texto: "Qual o valor do sinal?",
      variavel: "valor",
      validacao: "numero",
      proximo: "p",
    },
    {
      id: "p",
      tipo: "pix",
      valor: { tipo: "variavel", nome: "valor" },
      textoDepois: "Mande o comprovante aqui 🙂",
      proximo: "f",
    },
    { id: "f", tipo: "encerrar" },
  ],
});
const ctxPix: Contexto = {
  fluxos: [{ id: "x", nome: "X", fluxo: fluxoPix, ativo: true }],
  nomeEmpresa: "Pousada",
  pix: { tipoChave: "cnpj", chave: "11.222.333/0001-81", nome: "Pousada", cidade: "Maceio" },
};
const agora = new Date("2026-12-26T15:00:00Z");
const m = (texto: string) => ({ texto, recebidaEm: agora, primeiraDoContato: false });

test("motor: bloco PIX usa o valor respondido e segue o caminho", () => {
  const r1 = proximoPasso(null, m("oi"), ctxPix);
  const r2 = proximoPasso(r1.estado, m("200"), ctxPix);
  const pix = r2.acoes.find((a) => a.tipo === "pix");
  assert.ok(pix && pix.tipo === "pix");
  assert.equal(pix.valorCentavos, 20000);
  assert.equal(pix.chave, "11222333000181");
  assert.deepEqual(
    r2.acoes.map((a) => a.tipo),
    ["texto", "pix", "texto", "encerrar"],
  );
});

test("motor: sem chave PIX, chama a equipe em vez de mandar PIX errado", () => {
  const r1 = proximoPasso(null, m("oi"), { ...ctxPix, pix: null });
  const r2 = proximoPasso(r1.estado, m("200"), { ...ctxPix, pix: null });
  assert.equal(r2.estado.status, "humano");
  assert.ok(!r2.acoes.some((a) => a.tipo === "pix"));
});

test("fluxo: PIX só publica com a chave cadastrada", () => {
  assert.ok(validarFluxo(fluxoPix).some((p) => p.nivel === "erro" && p.bloco === "p"));
  assert.ok(!validarFluxo(fluxoPix, [], { pixConfigurado: true }).some((p) => p.nivel === "erro"));
});
