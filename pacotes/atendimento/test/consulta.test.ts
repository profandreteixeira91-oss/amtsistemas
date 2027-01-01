import { test } from "node:test";
import assert from "node:assert/strict";
import { conferirRascunho, type Fluxo } from "../src/fluxo.ts";
import { ligar, saidas } from "../src/grafo.ts";
import { proximoPasso, type Contexto, type ResolverConsulta } from "../src/motor.ts";
import { paraCanal } from "../src/saida.ts";

const fluxo: Fluxo = {
  versao: 1,
  blocos: [
    { id: "inicio", tipo: "inicio", gatilho: "qualquer", palavras: [], proximo: "c" },
    { id: "c", tipo: "consulta", fonte: "mensalidade", proximo: "fim", vazio: "nada", semCadastro: "quem" },
    { id: "fim", tipo: "encerrar", texto: "Até logo" },
    { id: "nada", tipo: "encerrar", texto: "Tudo em dia" },
    { id: "quem", tipo: "encerrar", texto: "Não achei seu cadastro" },
  ],
};

const ctx = (consultar?: ResolverConsulta): Contexto => ({
  fluxos: [{ id: "f", nome: "Principal", fluxo, ativo: true }],
  nomeEmpresa: "Dojo Teste",
  consultar,
});

const entrada = { texto: "oi", recebidaEm: new Date("2027-01-04T15:00:00Z"), primeiraDoContato: true };

test("consulta: manda as ações da fonte, guarda as variáveis e segue pela saída da situação", () => {
  const vistos: string[] = [];
  const r = proximoPasso(
    null,
    entrada,
    ctx((fonte) => {
      vistos.push(fonte);
      return {
        situacao: "ok",
        acoes: [{ tipo: "texto", texto: "Mensalidade de janeiro: R$ 150,00" }],
        variaveis: { valor: "150" },
      };
    }),
  );
  assert.deepEqual(vistos, ["mensalidade"]);
  assert.deepEqual(
    r.acoes.filter((a) => a.tipo === "texto").map((a) => a.tipo === "texto" && a.texto),
    ["Mensalidade de janeiro: R$ 150,00", "Até logo"],
  );
  assert.equal(r.estado.variaveis.valor, "150");

  const vazio = proximoPasso(null, entrada, ctx(() => ({ situacao: "vazio", acoes: [] })));
  assert.ok(vazio.acoes.some((a) => a.tipo === "texto" && a.texto === "Tudo em dia"));
  const sem = proximoPasso(null, entrada, ctx(() => ({ situacao: "sem_cadastro", acoes: [] })));
  assert.ok(sem.acoes.some((a) => a.tipo === "texto" && a.texto === "Não achei seu cadastro"));
});

test("consulta: saída não ligada segue por Respondeu; o texto da fonte não é interpolado", () => {
  const solto: Fluxo = {
    versao: 1,
    blocos: fluxo.blocos.map((b) => (b.tipo === "consulta" ? { ...b, vazio: undefined } : b)),
  };
  const r = proximoPasso(null, entrada, {
    ...ctx(() => ({ situacao: "vazio", acoes: [{ tipo: "texto", texto: "Nada em aberto {nome}" }] })),
    fluxos: [{ id: "f", nome: "Principal", fluxo: solto, ativo: true }],
  });
  const textos = r.acoes.filter((a) => a.tipo === "texto").map((a) => a.tipo === "texto" && a.texto);
  assert.deepEqual(textos, ["Nada em aberto {nome}", "Até logo"]);
});

test("consulta: sem resolvedor ou fonte indisponível chama a equipe", () => {
  for (const c of [ctx(), ctx(() => null)]) {
    const r = proximoPasso(null, entrada, c);
    assert.ok(r.acoes.some((a) => a.tipo === "transferir"));
    assert.equal(r.estado.status, "humano");
  }
});

test("consulta: o pedido ao sistema vai como evento interno, nunca para o cliente", () => {
  const r = proximoPasso(
    null,
    entrada,
    ctx(() => ({
      situacao: "ok",
      acoes: [
        { tipo: "texto", texto: "Aula marcada!" },
        { tipo: "sistema", fonte: "experimental", dados: { nome: "Ana" } },
      ],
    })),
  );
  const itens = paraCanal(r.acoes);
  assert.deepEqual(
    itens.filter((i) => i.para === "interno" && i.evento.tipo === "sistema"),
    [{ para: "interno", evento: { tipo: "sistema", fonte: "experimental", dados: { nome: "Ana" } } }],
  );
  assert.ok(!itens.some((i) => i.para === "cliente" && i.mensagem.tipo === "texto" && i.mensagem.texto.includes("Ana")));
});

test("consulta: só publica com fonte escolhida e oferecida pelo sistema", () => {
  assert.deepEqual(
    conferirRascunho(fluxo, [], { fontes: ["mensalidade"] }).problemas.filter((p) => p.nivel === "erro"),
    [],
  );
  const semFontes = conferirRascunho(fluxo).problemas;
  assert.ok(semFontes.some((p) => p.bloco === "c" && p.mensagem.includes("não está disponível")));
  const vazio: Fluxo = {
    versao: 1,
    blocos: fluxo.blocos.map((b) => (b.tipo === "consulta" ? { ...b, fonte: "" } : b)),
  };
  assert.ok(
    conferirRascunho(vazio, [], { fontes: ["mensalidade"] }).problemas.some((p) =>
      p.mensagem.includes("escolha o que consultar"),
    ),
  );
});

test("consulta: três saídas no desenho, ligadas e desligadas pela chave", () => {
  const c = fluxo.blocos.find((b) => b.tipo === "consulta")!;
  assert.deepEqual(
    saidas(c).map((s) => [s.chave, s.destino]),
    [
      ["proximo", "fim"],
      ["vazio", "nada"],
      ["sem_cadastro", "quem"],
    ],
  );
  const f2 = ligar(fluxo, "c", "sem_cadastro", undefined);
  const c2 = f2.blocos.find((b) => b.id === "c");
  assert.equal(c2?.tipo === "consulta" && c2.semCadastro, undefined);
});
