import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLANOS_ATD,
  TABELA_ATUAL,
  aposPagamentos,
  faturaAposPagamentoMp,
  faturaDaReferencia,
  hojeBrasilia,
  lerMetadadosNucleo,
  metodosDoAssist,
  nomeDaForma,
  periodoAte,
  periodoAteNoDia,
  precoDoPlano,
  primeiroVencimentoNucleo,
  proximoVencimento,
  refAssinaturaNucleo,
  referenciaFatura,
  statusDaCobrancaNucleo,
  somarMeses,
  tabelaParaAssinar,
} from "./cobranca.ts";
import { acessoDaAssinatura } from "./assinatura.ts";

test("precoDoPlano: anual = 10 mensalidades; tabela desconhecida cai na atual", () => {
  assert.equal(precoDoPlano(TABELA_ATUAL, "essencial", "mensal"), 9700);
  assert.equal(precoDoPlano(TABELA_ATUAL, "essencial", "anual"), 97000);
  assert.equal(precoDoPlano("xxxx", "essencial", "mensal"), 9700);
  assert.ok(PLANOS_ATD.find((p) => p.id === "essencial")?.disponivel);
  // Profissional (Instagram) só entra quando o Instagram existir.
  assert.equal(PLANOS_ATD.find((p) => p.id === "profissional")?.disponivel, false);
});

test("somarMeses: 31 vira o último dia do mês, sem escorregar o ano", () => {
  assert.equal(somarMeses("2026-01-31", 1), "2026-02-28");
  assert.equal(somarMeses("2028-01-31", 1), "2028-02-29");
  assert.equal(somarMeses("2026-12-15", 1), "2027-01-15");
  assert.equal(somarMeses("2026-03-31", 12), "2027-03-31");
});

test("periodoAte: fim do dia em Brasília do mesmo dia no mês seguinte", () => {
  assert.equal(periodoAte("2027-01-09", "mensal"), "2027-02-10T02:59:59.000Z");
  assert.equal(periodoAte("2027-01-09", "anual"), "2028-01-10T02:59:59.000Z");
});

test("hojeBrasilia: 1h da manhã em UTC ainda é ontem em Brasília", () => {
  assert.equal(hojeBrasilia(new Date("2026-12-27T01:00:00Z")), "2026-12-26");
  assert.equal(hojeBrasilia(new Date("2026-12-27T04:00:00Z")), "2026-12-27");
});

test("proximoVencimento: fim do teste ou do pago (mesmo vencido, na tolerância); depois, hoje", () => {
  const agora = new Date("2026-12-26T15:00:00Z");
  const v = (status: string, teste_fim: string | null, periodo_fim: string | null) =>
    proximoVencimento({ status, teste_fim, periodo_fim }, agora);
  assert.equal(v("teste", "2027-01-09T15:00:00Z", null), "2027-01-09");
  // Teste acabou ontem: ainda na tolerância, vence no fim do teste (pagar atrasado não ganha dias).
  assert.equal(v("teste", "2026-12-25T15:00:00Z", null), "2026-12-25");
  // Teste acabou faz uma semana: vence hoje.
  assert.equal(v("teste", "2026-12-19T15:00:00Z", null), "2026-12-26");
  assert.equal(v("ativa", "2026-11-01T15:00:00Z", "2027-01-05T02:59:59Z"), "2027-01-04");
  assert.equal(v("ativa", "2026-11-01T15:00:00Z", "2026-12-25T02:59:59Z"), "2026-12-24");
  assert.equal(v("ativa", "2026-11-01T15:00:00Z", "2026-12-10T02:59:59Z"), "2026-12-26");
  assert.equal(v("cancelada", "2026-11-01T15:00:00Z", "2027-01-05T02:59:59Z"), "2027-01-04");
});

test("referência da fatura: só uuid com o prefixo do AMT Assist", () => {
  const id = "3f2c9a10-1b2c-4d5e-8f90-a1b2c3d4e5f6";
  assert.equal(referenciaFatura(id), `atd:${id}`);
  assert.equal(faturaDaReferencia(`atd:${id}`), id);
  assert.equal(faturaDaReferencia(`atd:${id.toUpperCase()}`), id);
  assert.equal(faturaDaReferencia("dojo_invoice:" + id), null);
  assert.equal(faturaDaReferencia("atd:1; drop table"), null);
  assert.equal(faturaDaReferencia(null), null);
});

test("faturaAposPagamentoMp: aprovado no valor paga; estorno só do mesmo pagamento; tentativa não muda", () => {
  const aberta = { status: "pendente" as const, valor_centavos: 9700, mp_pagamento_id: null };
  const ok = {
    id: 123,
    status: "approved",
    payment_type_id: "bank_transfer",
    date_approved: "2026-12-26T10:00:00.000-03:00",
    transaction_amount: 97,
    currency_id: "BRL",
  };
  assert.deepEqual(faturaAposPagamentoMp(aberta, ok), {
    status: "pago",
    mp_pagamento_id: "123",
    forma: "bank_transfer",
    pago_em: "2026-12-26T10:00:00.000-03:00",
  });
  // Pagou uma fatura cancelada (link antigo): dinheiro recebido vale.
  assert.equal(faturaAposPagamentoMp({ ...aberta, status: "cancelado" }, ok)?.status, "pago");
  // Valor menor ou outra moeda: não paga.
  assert.equal(faturaAposPagamentoMp(aberta, { ...ok, transaction_amount: 9.7 }), null);
  assert.equal(faturaAposPagamentoMp(aberta, { ...ok, currency_id: "USD" }), null);
  // Recusado, pendente: a fatura continua em aberto.
  assert.equal(faturaAposPagamentoMp(aberta, { ...ok, status: "rejected" }), null);
  assert.equal(faturaAposPagamentoMp(aberta, { ...ok, status: "pending" }), null);
  const paga = { status: "pago" as const, valor_centavos: 9700, mp_pagamento_id: "123" };
  // Já paga: o mesmo aviso de novo, ou um segundo pagamento, não muda nada.
  assert.equal(faturaAposPagamentoMp(paga, ok), null);
  assert.equal(faturaAposPagamentoMp(paga, { ...ok, id: 999 }), null);
  assert.equal(faturaAposPagamentoMp(paga, { ...ok, status: "refunded" })?.status, "estornado");
  assert.equal(faturaAposPagamentoMp(paga, { ...ok, status: "charged_back" })?.status, "estornado");
  // Estorno de outro pagamento não desfaz esta fatura.
  assert.equal(faturaAposPagamentoMp(paga, { ...ok, id: 999, status: "refunded" }), null);
  assert.equal(nomeDaForma("bank_transfer"), "PIX");
  assert.equal(nomeDaForma("ticket"), "Boleto");
  assert.equal(nomeDaForma(null), null);
});

test("aposPagamentos: 1º pagamento ativa o teste; nunca diminui sem estorno; estorno tira", () => {
  const p1 = { status: "pago" as const, periodoAte: "2027-02-10T02:59:59.000Z" };
  assert.deepEqual(aposPagamentos({ status: "teste", periodo_fim: null }, [p1]), {
    status: "ativa",
    periodo_fim: "2027-02-10T02:59:59.000Z",
  });
  assert.deepEqual(
    aposPagamentos({ status: "teste", periodo_fim: null }, [
      { status: "pendente", periodoAte: p1.periodoAte },
    ]),
    { status: "teste", periodo_fim: null },
  );
  // Cortesia da AMT (pago até maior que os pagamentos) continua.
  assert.equal(
    aposPagamentos({ status: "ativa", periodo_fim: "2027-06-01T00:00:00.000Z" }, [p1]).periodo_fim,
    "2027-06-01T00:00:00.000Z",
  );
  // Estornou o único pagamento: fica sem período pago.
  assert.deepEqual(
    aposPagamentos({ status: "ativa", periodo_fim: p1.periodoAte }, [
      { ...p1, status: "estornado" },
    ]),
    { status: "ativa", periodo_fim: null },
  );
  assert.equal(
    aposPagamentos({ status: "cancelada", periodo_fim: null }, [p1]).status,
    "cancelada",
  );
});

test("acesso: quem assinou no teste tem 3 dias de tolerância para a 1ª fatura", () => {
  const agora = new Date("2026-12-26T15:00:00Z");
  const em = (d: number) => new Date(agora.getTime() + d * 86400_000).toISOString();
  const assinou = {
    status: "teste" as const,
    teste_fim: em(-1),
    periodo_fim: null,
    assinada_em: "2026-12-20T15:00:00Z",
  };
  const a = acessoDaAssinatura(assinou, agora);
  assert.equal(a.liberado, true);
  assert.equal(a.situacao, "atrasada");
  assert.equal(acessoDaAssinatura({ ...assinou, teste_fim: em(-4) }, agora).liberado, false);
  assert.equal(acessoDaAssinatura({ ...assinou, assinada_em: null }, agora).liberado, false);
  // Cancelou durante o teste: o teste vale até o fim.
  const c = acessoDaAssinatura(
    { status: "cancelada", teste_fim: em(5), periodo_fim: null, assinada_em: null },
    agora,
  );
  assert.equal(c.liberado, true);
  assert.equal(c.situacao, "encerrando");
});

test("acesso: em dia avisa nos 3 últimos dias", () => {
  const agora = new Date("2026-12-26T15:00:00Z");
  const em = (d: number) => new Date(agora.getTime() + d * 86400_000).toISOString();
  const base = { status: "ativa" as const, teste_fim: em(-40), assinada_em: em(-40) };
  assert.equal(acessoDaAssinatura({ ...base, periodo_fim: em(10) }, agora).aviso, null);
  const perto = acessoDaAssinatura({ ...base, periodo_fim: em(2) }, agora);
  assert.equal(perto.situacao, "em_dia");
  assert.match(perto.aviso ?? "", /vence em 2 dias/);
});

test("tabelaParaAssinar: a de teste só vale para a empresa marcada; quem assinou mantém a sua", () => {
  assert.equal(tabelaParaAssinar({ assinada_em: null, tabela_preco: "2026-12" }), TABELA_ATUAL);
  assert.equal(tabelaParaAssinar({ assinada_em: null, tabela_preco: "teste" }), "teste");
  assert.equal(
    tabelaParaAssinar({ assinada_em: "2026-12-20T00:00:00Z", tabela_preco: "2026-11" }),
    "2026-11",
  );
  assert.equal(precoDoPlano("teste", "essencial", "mensal"), 200);
  assert.equal(precoDoPlano("teste", "essencial", "anual"), 2000);
  // A página pública lê a tabela atual: o preço de teste nunca aparece lá.
  assert.equal(precoDoPlano(TABELA_ATUAL, "essencial", "mensal"), 9700);
});

test("núcleo: boleto só a partir de R$ 5,00 (tabela teste fica sem boleto)", () => {
  assert.deepEqual(metodosDoAssist(9700), ["pix_automatico", "cartao", "pix", "boleto"]);
  assert.deepEqual(metodosDoAssist(200), ["pix_automatico", "cartao", "pix"]);
});

test("núcleo: período pago vai até o vencimento seguinte no dia da assinatura (31 volta a ser 31)", () => {
  assert.equal(periodoAteNoDia("2027-01-31", "mensal", 31), "2027-03-01T02:59:59.000Z"); // 28/02 23:59:59 Brasília
  assert.equal(periodoAteNoDia("2027-02-28", "mensal", 31), "2027-04-01T02:59:59.000Z"); // 31/03
  assert.equal(periodoAteNoDia("2027-01-10", "anual", 10), "2028-01-11T02:59:59.000Z");
});

test("núcleo: pagar atrasado vence hoje no núcleo, mas o dia e o período seguem o vencimento real", () => {
  assert.deepEqual(primeiroVencimentoNucleo("2026-12-26", "2026-12-28"), {
    primeiro: "2026-12-28",
    dia: 26,
  });
  assert.deepEqual(primeiroVencimentoNucleo("2027-01-11", "2026-12-28"), {
    primeiro: "2027-01-11",
    dia: 11,
  });
});

test("núcleo: referência igual para o mesmo pedido, outra com plano, valor ou tentativa diferente", () => {
  const e = "3f2c1a9e-0000-4000-8000-000000000001";
  const d = {
    plano: "essencial" as const,
    ciclo: "mensal" as const,
    valorCentavos: 9700,
    vencimento: "2027-01-11",
  };
  assert.equal(refAssinaturaNucleo(e, d), refAssinaturaNucleo(e, { ...d }));
  assert.notEqual(refAssinaturaNucleo(e, d), refAssinaturaNucleo(e, { ...d, ciclo: "anual" }));
  assert.notEqual(refAssinaturaNucleo(e, d), refAssinaturaNucleo(e, d, "x1"));
  assert.ok(refAssinaturaNucleo(e, { ...d, valorCentavos: 100_000_000 }, "zzzzzzzz").length <= 100);
});

test("núcleo: estado da cobrança vira o da fatura; metadados de outro sistema são ignorados", () => {
  assert.equal(statusDaCobrancaNucleo("paga"), "pago");
  assert.equal(statusDaCobrancaNucleo("vencida"), "pendente");
  assert.equal(statusDaCobrancaNucleo("pendente"), "pendente");
  assert.equal(statusDaCobrancaNucleo("cancelada"), "cancelado");
  assert.equal(statusDaCobrancaNucleo("estornada"), "estornado");
  const ok = {
    empresa_id: "3F2C1A9E-0000-4000-8000-000000000001",
    plano: "essencial",
    ciclo: "anual",
    dia: 11,
  };
  assert.deepEqual(lerMetadadosNucleo(ok), { ...ok, empresa_id: ok.empresa_id.toLowerCase() });
  assert.equal(lerMetadadosNucleo({ ...ok, plano: "rede" }), null);
  assert.equal(lerMetadadosNucleo({ ...ok, dia: 32 }), null);
  assert.equal(lerMetadadosNucleo({ pedido: "1234" }), null);
  assert.equal(lerMetadadosNucleo(null), null);
  assert.equal(nomeDaForma("pix_automatico"), "Pix Automático");
});
