import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { limiteDoDia } from "./aquecimento.ts";
import { checkLocalMessages, mensagensProntas, ofertaDoSegmento, parseResult, PROSPECT_OPTOUT_LINE, withOptoutLine } from "./ia.ts";
import { isAutoReply } from "./respostas.ts";

const cfg = { limite_whatsapp_dia: 10, limite_email_dia: 20, aquecimento_inicio: "2026-12-22" };
const dia = (d: string) => new Date(`${d}T15:00:00Z`);

Deno.test("aquecimento: 30% na 1ª semana, 55%, 80% e o limite cheio da 4ª em diante", () => {
  assertEquals([limiteDoDia(cfg, "whatsapp", dia("2026-12-22")), limiteDoDia(cfg, "email", dia("2026-12-22"))], [3, 6]);
  assertEquals(limiteDoDia(cfg, "whatsapp", dia("2026-12-28")), 3, "ainda a 1ª semana");
  assertEquals([limiteDoDia(cfg, "whatsapp", dia("2026-12-29")), limiteDoDia(cfg, "email", dia("2026-12-29"))], [6, 11]);
  assertEquals([limiteDoDia(cfg, "whatsapp", dia("2027-01-05")), limiteDoDia(cfg, "email", dia("2027-01-05"))], [8, 16]);
  assertEquals([limiteDoDia(cfg, "whatsapp", dia("2027-01-12")), limiteDoDia(cfg, "email", dia("2027-02-20"))], [10, 20]);
  assertEquals(limiteDoDia({ ...cfg, aquecimento_inicio: null }, "whatsapp", dia("2026-12-22")), 10, "sem aquecimento");
  assertEquals(limiteDoDia({ ...cfg, limite_whatsapp_dia: 1 }, "whatsapp", dia("2026-12-22")), 1, "nunca menos de 1");
  assertEquals(limiteDoDia({ ...cfg, limite_whatsapp_dia: 0 }, "whatsapp", dia("2026-12-22")), 0, "canal zerado continua zerado");
});

Deno.test("WhatsApp da prospecção sempre termina com a linha fixa do SAIR (o suporte do Dojo reconhece por ela)", () => {
  const ia = "Olá, equipe da Padaria Sol!\n\nPosso te mostrar um exemplo?\n\nSe não quiser receber nosso contato, é só responder SAIR.";
  const out = withOptoutLine(ia);
  assert(out.endsWith(`\n\n${PROSPECT_OPTOUT_LINE}`));
  assertEquals(out.match(/SAIR/g)?.length, 1, "uma linha só");
  assertEquals(withOptoutLine(out), out, "aplicar de novo não muda");
  assertEquals(withOptoutLine(""), "");
  assertEquals(PROSPECT_OPTOUT_LINE, "Se não quiser receber contato da AMT Sistemas, é só responder SAIR.");
});

Deno.test("resposta da IA: aceita o JSON cercado por ```json e recusa sem as mensagens", () => {
  const json = JSON.stringify({
    segmento: "Padaria", classificacao: "Alta", confianca: "média", oportunidades: [{ titulo: "Site", servico: "Site institucional" }],
    email_assunto: "Padaria Sol: site", email_corpo: "Olá!", whatsapp: "Oi! Tudo bem?", followup_48h: "Retomando.", followup_5d: "Último contato.",
  });
  const r = parseResult("```json\n" + json + "\n```");
  assertEquals(r.analysis.classificacao, "alta");
  assertEquals(r.analysis.confianca, "media");
  assert(r.messages.whatsapp.endsWith(PROSPECT_OPTOUT_LINE));
  assert(r.messages.followup_5d.endsWith(PROSPECT_OPTOUT_LINE));
  assertThrows(() => parseResult("não sei"), Error, "fora do formato");
  assertThrows(() => parseResult(JSON.stringify({ whatsapp: "oi" })), Error, "não gerou");
});

Deno.test("resposta automática do WhatsApp Business não conta como resposta", () => {
  for (const t of ["Dona Coxita agradece seu contato. Como podemos ajudar?", "Boa noite, estamos fechados! Funcionamento das 18 às 00 horas",
    "Seja bem-vindo ao Mahr Gastronomia!", "🎄 ENCOMENDAS DE NATAL ABERTAS!"]) {
    assert(isAutoReply(t, 30), t);
  }
  assert(isAutoReply("Seja bem-vindo!", 7200));
  assertEquals(isAutoReply("Oi, quanto custa um site?", 7200), false);
  assertEquals(isAutoReply("🎄 ENCOMENDAS DE NATAL ABERTAS!", 7200), false, "divulgação horas depois: a equipe olha");
});

Deno.test("IA local: recusa mensagem que não cita a empresa ou inventa engajamento (teste de 21/12/2026)", () => {
  const base = { email_assunto: "x", email_corpo: "Olá, equipe da Padaria Pão de Mel!", whatsapp: "Olá, equipe da Padaria Pão de Mel! Vi vocês em Arapiraca.", followup_48h: "Retomando.", followup_5d: "Último contato." };
  assertEquals(checkLocalMessages(base, "Padaria Pão de Mel"), null);
  assert(checkLocalMessages({ ...base, whatsapp: "Oi, sou André. Você já tem um site?" }, "Padaria Pão de Mel")?.includes("WhatsApp"));
  assert(checkLocalMessages({ ...base, email_corpo: "A Padaria Pão de Mel tem um bom engajamento no Instagram" }, "Padaria Pão de Mel")?.includes("engajamento"));
});

Deno.test("oferta do segmento: ótica não recebe cardápio", () => {
  assertEquals(ofertaDoSegmento("Ótica", "Óticas Larissa Antares").includes("exame de vista"), true);
  assertEquals(ofertaDoSegmento("Gráfica", "Gráfica Rápida").includes("orçamento online"), true);
  assertEquals(ofertaDoSegmento("Restaurante", "Sabor da Terra").includes("cardápio"), true);
  const m = { whatsapp: "Olá, equipe da Óticas Larissa! Posso criar um site com cardápio.", email_corpo: "Óticas Larissa", followup_48h: "", followup_5d: "" } as any;
  assertEquals(checkLocalMessages(m, "Óticas Larissa Antares", "Ótica"), "a mensagem fala em cardápio para empresa que não é de alimentação");
  assertEquals(checkLocalMessages(m, "Lanchonete Larissa", "Lanchonete"), null);
});

Deno.test("IA local: mensagem que repete o contato da empresa é recusada", () => {
  const m = { whatsapp: "Olá, equipe da Ótica Lucena! Fui encontrado em Maceió/AL sem site próprio e sem WhatsApp celular.", email_corpo: "Ótica Lucena", followup_48h: "", followup_5d: "" } as any;
  assert(checkLocalMessages(m, "Ótica Lucena", "optician")?.startsWith("a mensagem repete dado interno"));
});

Deno.test("texto pronto do segmento: nome, cidade, oferta do ramo e linha do SAIR, e passa na conferência", () => {
  const { messages: m } = mensagensProntas({ nome: "Ótica Lucena", cidade: "Maceió", uf: "AL", categoria: "optician" }, "André, AMT Sistemas");
  assert(m.whatsapp.startsWith("Olá, equipe da Ótica Lucena!"));
  assert(m.whatsapp.includes("Maceió/AL") && m.whatsapp.includes("exame de vista"));
  assert(m.whatsapp.endsWith(PROSPECT_OPTOUT_LINE));
  assert(m.email_corpo.includes("André, AMT Sistemas\namtsistemas.com.br"));
  assertEquals(checkLocalMessages(m, "Ótica Lucena", "optician"), null);
  assertEquals(mensagensProntas({ nome: "Restaurante e Pizzaria Sabor Nordestino do Litoral", cidade: null, uf: null, categoria: "Restaurante" }, "A").messages.email_assunto, "Um site próprio para a sua empresa");
});
