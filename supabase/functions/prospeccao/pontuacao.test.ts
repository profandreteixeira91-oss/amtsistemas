import { assert, assertEquals } from "jsr:@std/assert@1";
import { dorDasAvaliacoes, faixaDa, scoreLead } from "./pontuacao.ts";
import { checkSite } from "./site.ts";

const hoje = new Date("2026-12-21T12:00:00Z");

Deno.test("nota: quente (sem site, muito avaliada, recente, celular, dor nas avaliações)", () => {
  const r = scoreLead({
    situacao_site: "sem_site", operacional: true, total_avaliacoes: 87, avaliacao: 4.6, ultima_avaliacao_em: "2026-12-01T00:00:00Z",
    tem_horario: true, telefone: true, celular: true, dor: "demora no orçamento",
  }, {}, hoje);
  assertEquals(r.nota, 30 + 15 + 15 + 10 + 5 + 3 + 5 + 5);
  assertEquals(r.faixa, "quente");
  assertEquals(r.descartar, null);
  assertEquals(r.motivos.slice(0, 3), ["Sem site", "Clientes reclamam de demora no orçamento", "87 avaliações"]);
});

Deno.test("nota: morno (só Instagram, poucas avaliações, celular) e frio (site fraco, sem nada)", () => {
  const morno = scoreLead({ situacao_site: "rede_social", total_avaliacoes: 20, avaliacao: 4.2, telefone: true, celular: true, tem_horario: true }, {}, hoje);
  assertEquals(morno.nota, 20 + 8 + 5 + 3 + 5 + 5);
  assertEquals(morno.faixa, "morno");
  const frio = scoreLead({ situacao_site: "fraco", telefone: true }, {}, hoje);
  assertEquals([frio.nota, frio.faixa], [15, "frio"]);
});

Deno.test("nota: franquia perde 25, fechada e não contatar são descartadas, site funcionando também", () => {
  const base = { situacao_site: "sem_site" as const, total_avaliacoes: 60, telefone: true, celular: true };
  assertEquals(scoreLead(base, {}, hoje).nota - scoreLead({ ...base, franquia: true }, {}, hoje).nota, 25);
  assert(scoreLead({ ...base, operacional: false }, {}, hoje).descartar);
  assert(scoreLead({ ...base, nao_contatar: true }, {}, hoje).descartar);
  assert(scoreLead({ ...base, contatado_90_dias: true }, {}, hoje).descartar);
  assertEquals(scoreLead({ ...base, situacao_site: "ok" }, {}, hoje).descartar, "Já tem site funcionando");
});

Deno.test("nota: CNPJ de 6 a 24 meses soma; pesos da configuração sobrescrevem; nunca passa de 0 a 100", () => {
  const r = scoreLead({ situacao_site: "sem_site", cnpj_aberto_em: "2026-01-10", porte: "ME" }, {}, hoje);
  assertEquals(r.nota, 30 + 5 + 10);
  assertEquals(scoreLead({ situacao_site: "sem_site" }, { sem_site: 50 }, hoje).nota, 50);
  assertEquals(scoreLead({ situacao_site: "fraco", franquia: true }, {}, hoje).nota, 0);
  assertEquals([faixaDa(70), faixaDa(69), faixaDa(40), faixaDa(39)], ["quente", "morno", "morno", "frio"]);
});

Deno.test("avaliações: a dor mais citada nas avaliações ruins vira só um rótulo", () => {
  assertEquals(dorDasAvaliacoes([
    { texto: "Pedi orçamento e nunca mandaram", nota: 2 },
    { texto: "Demorou demais o orçamento", nota: 1 },
    { texto: "Ótimo atendimento, demorou um pouco", nota: 5 },
  ]), "demora no orçamento");
  assertEquals(dorDasAvaliacoes([{ texto: "Excelente!", nota: 5 }]), null);
});

Deno.test("site: vazio, rede social e endereço inválido sem abrir a internet", async () => {
  assertEquals(await checkSite(null), "sem_site");
  assertEquals(await checkSite("https://instagram.com/graficadojoao"), "rede_social");
  assertEquals(await checkSite("linktr.ee/otica"), "rede_social");
  assertEquals(await checkSite("http://endereco-que-nao-existe.invalid", 2000), "quebrado");
});
