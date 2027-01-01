import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarGrade, resumirGrade, validarGrade, type GradeHorario } from "../src/horario.ts";
import { fluxoSchema, validarFluxo } from "../src/fluxo.ts";
import { proximoPasso, type Contexto } from "../src/motor.ts";

const comercial: GradeHorario = {
  1: [{ inicio: "08:00", fim: "18:00" }],
  2: [{ inicio: "08:00", fim: "18:00" }],
  3: [{ inicio: "08:00", fim: "18:00" }],
  4: [{ inicio: "08:00", fim: "18:00" }],
  5: [{ inicio: "08:00", fim: "18:00" }],
  6: [{ inicio: "08:00", fim: "12:30" }],
  0: [],
};

test("horário por extenso: agrupa dias seguidos iguais, segunda primeiro", () => {
  assert.equal(resumirGrade(comercial), "segunda a sexta, das 8h às 18h; sábado, das 8h às 12h30");
  assert.equal(resumirGrade({}), "24 horas, todos os dias");
  assert.equal(resumirGrade({ 0: [] }), "fechado");
  const todos = Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((d) => [d, [{ inicio: "09:00", fim: "22:00" }]]),
  );
  assert.equal(resumirGrade(todos), "todos os dias, das 9h às 22h");
  assert.equal(
    resumirGrade({
      6: [
        { inicio: "11:00", fim: "15:00" },
        { inicio: "18:00", fim: "23:00" },
      ],
      0: [
        { inicio: "11:00", fim: "15:00" },
        { inicio: "18:00", fim: "23:00" },
      ],
    }),
    "sábado e domingo, das 11h às 15h e das 18h às 23h",
  );
  assert.equal(
    resumirGrade({
      1: [{ inicio: "08:00", fim: "12:00" }],
      3: [{ inicio: "08:00", fim: "12:00" }],
    }),
    "segunda, das 8h às 12h; quarta, das 8h às 12h",
  );
});

test("horário: confere formato, início = fim e sobreposição (inclusive passando da meia-noite)", () => {
  assert.deepEqual(validarGrade(comercial), []);
  assert.deepEqual(validarGrade({ 1: [{ inicio: "25:00", fim: "18:00" }] }), [
    "segunda: confira os horários (use HH:MM).",
  ]);
  assert.deepEqual(validarGrade({ 2: [{ inicio: "08:00", fim: "08:00" }] }), [
    "terça: o início e o fim não podem ser iguais.",
  ]);
  assert.deepEqual(
    validarGrade({
      5: [
        { inicio: "08:00", fim: "13:00" },
        { inicio: "12:00", fim: "18:00" },
      ],
    }),
    ["sexta: dois horários se sobrepõem."],
  );
  assert.deepEqual(
    validarGrade({
      6: [
        { inicio: "10:00", fim: "14:00" },
        { inicio: "18:00", fim: "02:00" },
      ],
    }),
    [],
  );
  assert.deepEqual(
    validarGrade({
      6: [
        { inicio: "18:00", fim: "02:00" },
        { inicio: "20:00", fim: "22:00" },
      ],
    }),
    ["sábado: dois horários se sobrepõem."],
  );
});

test("horário: normaliza para HH:MM em ordem", () => {
  assert.deepEqual(
    normalizarGrade({
      1: [
        { inicio: "14:00", fim: "18:00" },
        { inicio: "8:00", fim: "12:00" },
      ],
    }),
    {
      1: [
        { inicio: "08:00", fim: "12:00" },
        { inicio: "14:00", fim: "18:00" },
      ],
    },
  );
});

const fluxo = fluxoSchema.parse({
  blocos: [
    { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "h" },
    { id: "h", tipo: "horario", aberto: "a", fechado: "f" },
    { id: "a", tipo: "mensagem", texto: "Estamos atendendo ({horario})." },
    { id: "f", tipo: "mensagem", texto: "Fora do horário. Atendemos {horario}." },
  ],
});
const ctx: Contexto = {
  fluxos: [{ id: "x", nome: "X", fluxo, ativo: true }],
  nomeEmpresa: "Loja",
  horario: comercial,
};
const domingo = new Date("2026-12-27T15:00:00Z"); // domingo, 12h em Brasília
const msg = (agora: Date) => ({ texto: "oi", recebidaEm: agora, primeiraDoContato: true });

test("motor: {horario} sai por extenso e o caminho segue o horário", () => {
  const r = proximoPasso(null, msg(domingo), ctx);
  assert.deepEqual(r.acoes[0], {
    tipo: "texto",
    texto: "Fora do horário. Atendemos segunda a sexta, das 8h às 18h; sábado, das 8h às 12h30.",
  });
});

test("simulador: forçar aberto muda o caminho, mas {horario} continua o horário real", () => {
  const r = proximoPasso(null, msg(domingo), { ...ctx, forcarHorario: "aberto" });
  assert.deepEqual(r.acoes[0], {
    tipo: "texto",
    texto: "Estamos atendendo (segunda a sexta, das 8h às 18h; sábado, das 8h às 12h30).",
  });
});

test("fluxo: pergunta não pode guardar a resposta em nome reservado", () => {
  const f = fluxoSchema.parse({
    blocos: [
      { id: "i", tipo: "inicio", gatilho: "qualquer", proximo: "p" },
      { id: "p", tipo: "pergunta", texto: "Que horas?", variavel: "horario", proximo: "e" },
      { id: "e", tipo: "encerrar" },
    ],
  });
  assert.ok(
    validarFluxo(f).some(
      (p) => p.nivel === "erro" && p.bloco === "p" && p.mensagem.includes("horario"),
    ),
  );
});
