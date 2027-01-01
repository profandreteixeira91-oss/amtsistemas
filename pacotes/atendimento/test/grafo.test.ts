import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirRascunho, fluxoSchema, type BlocoDe } from "../src/fluxo.ts";
import { PALETA, fluxoEmBranco, ligar, novoBloco, novoId, removerBlocos, saidas } from "../src/grafo.ts";

test("editor: fluxo em branco é válido e só falta ligar as opções do menu", () => {
  const f = fluxoEmBranco();
  assert.ok(fluxoSchema.safeParse(f).success);
  const { problemas } = conferirRascunho(f);
  const erros = problemas.filter((p) => p.nivel === "erro");
  assert.equal(erros.length, 2);
  assert.ok(erros.every((p) => p.bloco === "menu_1"));
});

test("editor: todo bloco novo da paleta tem o formato certo", () => {
  for (const tipo of PALETA) {
    const r = fluxoSchema.safeParse({ blocos: [novoBloco(tipo, `${tipo}_1`, { x: 0, y: 0 })] });
    assert.ok(r.success, `${tipo}: ${r.success ? "" : r.error.message}`);
  }
});

test("editor: ligar e desligar saídas pela chave do handle", () => {
  let f = fluxoEmBranco();
  f = ligar(f, "menu_1", "opcao:o1", "mensagem_1");
  const menu = f.blocos.find((b) => b.id === "menu_1") as BlocoDe<"menu">;
  assert.equal(menu.opcoes[0].proximo, "mensagem_1");
  assert.equal(saidas(menu).find((s) => s.chave === "opcao:o1")?.destino, "mensagem_1");
  f = ligar(f, "menu_1", "opcao:o1", undefined);
  assert.equal(
    (f.blocos.find((b) => b.id === "menu_1") as BlocoDe<"menu">).opcoes[0].proximo,
    undefined,
  );
  assert.equal(ligar(f, "menu_1", "invalido", "menu_1"), f); // bloco não liga nele mesmo
});

test("editor: excluir bloco desfaz as setas que chegavam nele; Início não sai", () => {
  const f = removerBlocos(fluxoEmBranco(), ["mensagem_1", "inicio"]);
  assert.deepEqual(
    f.blocos.map((b) => b.id),
    ["inicio", "menu_1"],
  );
  assert.equal((f.blocos[0] as BlocoDe<"inicio">).proximo, undefined);
});

test("editor: ids novos não repetem", () => {
  const f = fluxoEmBranco();
  assert.equal(novoId(f, "menu"), "menu_2");
  assert.equal(novoId(f, "pix"), "pix_1");
});

test("rascunho incompleto: aponta o bloco e o campo em português", () => {
  const f = fluxoEmBranco();
  const quebrado = {
    ...f,
    blocos: f.blocos.map((b) => (b.id === "menu_1" ? { ...b, texto: "" } : b)),
  };
  const r = conferirRascunho(quebrado);
  assert.equal(r.fluxo, null);
  assert.deepEqual(r.problemas, [
    { nivel: "erro", bloco: "menu_1", mensagem: "Menu: confira o texto." },
  ]);
});
