import { test } from "node:test";
import assert from "node:assert/strict";
import { fluxoSchema, validarFluxo } from "./fluxo.ts";
import { SEGMENTOS_MODELO, montarModelo, type DadosModelo } from "./modelos.ts";
import { proximoPasso, type Contexto, type Estado } from "./motor.ts";

const completo: DadosModelo = {
  horario: "todos os dias, das 8h às 18h",
  endereco: "Rua da Praia, 100, São Miguel dos Milagres/AL",
  mapa: "https://maps.app.goo.gl/exemplo",
  instagram: "@pousadateste",
  catalogo: { tipo: "documento", url: "https://exemplo.com/precos.pdf", nome: "precos.pdf" },
  lista: "Suíte Mar: até 3 pessoas\nSuíte Jardim: até 2 pessoas",
  usarPix: true,
  checkin: "14h",
  checkout: "12h",
  pontoEncontro: "Píer do Toque",
  oQueLevar: "protetor solar, toalha e água",
  delivery: true,
};

for (const segmento of SEGMENTOS_MODELO) {
  for (const [nome, dados] of [
    ["sem dados", {}],
    ["completo", completo],
  ] as const) {
    test(`modelo ${segmento} (${nome}): formato certo, publica sem erro nem aviso`, () => {
      const f = montarModelo(segmento, dados);
      assert.ok(fluxoSchema.safeParse(f).success);
      const problemas = validarFluxo(f, [], { pixConfigurado: true });
      assert.deepEqual(problemas, []);
      assert.ok(
        f.blocos.every((b) => b.posicao),
        "todo bloco tem posição no desenho",
      );
      const textos: string[] = [];
      const coletar = (v: unknown) => {
        if (typeof v === "string") textos.push(v);
        else if (v && typeof v === "object") Object.values(v).forEach(coletar);
      };
      coletar(f.blocos);
      for (const t of textos) assert.ok(!/\[|\]|undefined|null/.test(t), `texto com sobra: ${t}`);
    });
  }
}

const ctx = (segmento: (typeof SEGMENTOS_MODELO)[number]): Contexto => ({
  fluxos: [{ id: "m", nome: "Modelo", fluxo: montarModelo(segmento, completo), ativo: true }],
  nomeEmpresa: "Empresa Teste",
  nomeContato: "Maria Souza",
  pix: { tipoChave: "cpf", chave: "52998224725", nome: "Empresa Teste", cidade: "Maceio" },
});

function conversa(c: Contexto, mensagens: string[]) {
  let estado: Estado | null = null;
  let ultimo = proximoPasso(
    null,
    { texto: "oi", recebidaEm: new Date(), primeiraDoContato: true },
    c,
  );
  for (const texto of mensagens) {
    estado = ultimo.estado;
    ultimo = proximoPasso(estado, { texto, recebidaEm: new Date(), primeiraDoContato: false }, c);
  }
  return ultimo;
}

test("modelo pousada: reserva pergunta datas e hóspedes e passa para a equipe com o resumo", () => {
  const r = conversa(ctx("pousada"), ["1", "10/01 a 13/01", "2 adultos"]);
  assert.equal(r.estado.status, "humano");
  assert.deepEqual(r.estado.etiquetas, ["reserva"]);
  const texto = r.acoes.find((a) => a.tipo === "texto");
  assert.ok(texto && texto.tipo === "texto" && texto.texto.includes("10/01 a 13/01, 2 adultos"));
});

test("modelo passeio: palavra do menu e data validada", () => {
  const r = conversa(ctx("passeio"), [
    "quero reservar",
    "Piscinas naturais",
    "amanhã",
    "15/01",
    "4",
  ]);
  assert.equal(r.estado.status, "humano");
  assert.equal(r.estado.variaveis.data, "15/01");
  assert.equal(r.estado.variaveis.pessoas, "4");
});

test("modelo restaurante: cardápio manda o PDF e oferece o menu de novo", () => {
  const r = conversa(ctx("restaurante"), ["1"]);
  assert.deepEqual(
    r.acoes.map((a) => a.tipo),
    ["midia", "menu"],
  );
  assert.equal(r.estado.aguardando?.blocoId, "menu_mais");
});

test("modelo comércio: PIX e depois a equipe confere o comprovante", () => {
  const f = montarModelo("comercio", completo);
  const menu = f.blocos.find((b) => b.id === "menu_principal");
  assert.ok(menu?.tipo === "menu");
  const n = menu.opcoes.findIndex((o) => o.proximo === "pix") + 1;
  const r = conversa(ctx("comercio"), [String(n)]);
  assert.ok(r.acoes.some((a) => a.tipo === "pix"));
  assert.equal(r.estado.status, "humano");
});

test("modelos sem PIX não oferecem PIX", () => {
  for (const s of SEGMENTOS_MODELO)
    assert.ok(!montarModelo(s, { usarPix: false }).blocos.some((b) => b.tipo === "pix"), s);
});
