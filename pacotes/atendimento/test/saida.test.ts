import { test } from "node:test";
import assert from "node:assert/strict";
import { paraCanal, textoDoMenu } from "../src/saida.ts";
import type { Acao } from "../src/motor.ts";

const pix = (over: Partial<Extract<Acao, { tipo: "pix" }>> = {}): Acao => ({
  tipo: "pix",
  copiaECola: "000201...6304ABCD",
  chave: "52998224725",
  tipoChave: "cpf",
  valorCentavos: 15000,
  enviarQr: true,
  enviarCopiaECola: true,
  enviarChave: true,
  ...over,
});

test("saída: menu vira texto numerado; menu repetido sai só com a lista", () => {
  assert.equal(
    textoDoMenu("Como posso ajudar?", [
      { numero: 1, rotulo: "Reservas" },
      { numero: 2, rotulo: "Valores" },
    ]),
    "Como posso ajudar?\n\n1. Reservas\n2. Valores",
  );
  assert.equal(textoDoMenu("", [{ numero: 1, rotulo: "A" }]), "1. A");
});

test("saída: PIX completo = QR com valor, aviso, copia e cola sozinho e chave", () => {
  const itens = paraCanal([pix()]);
  const nbsp = (t: string) => t.replace(/\u00a0/g, " ");
  assert.deepEqual(
    JSON.parse(nbsp(JSON.stringify(itens.map((i) => i.para === "cliente" && i.mensagem)))),
    [
      { tipo: "pix_qr", copiaECola: "000201...6304ABCD", legenda: "QR Code do PIX: R$ 150,00" },
      { tipo: "texto", texto: "PIX copia e cola 👇" },
      { tipo: "texto", texto: "000201...6304ABCD" },
      { tipo: "texto", texto: "Chave PIX (CPF): 52998224725" },
    ],
  );
});

test("saída: só a chave leva o valor junto; eventos internos não vão para o cliente", () => {
  const itens = paraCanal([
    pix({ enviarQr: false, enviarCopiaECola: false }),
    { tipo: "etiquetas", adicionar: ["reserva"], remover: [] },
    { tipo: "transferir", motivo: "bloco" },
  ]);
  const cliente = itens.filter((i) => i.para === "cliente");
  assert.equal(cliente.length, 1);
  assert.match(JSON.stringify(cliente[0]), /Valor: R\$.150,00\\nChave PIX \(CPF\): 52998224725/);
  assert.deepEqual(
    itens.filter((i) => i.para === "interno").map((i) => i.para === "interno" && i.evento.tipo),
    ["etiquetas", "transferir"],
  );
});
