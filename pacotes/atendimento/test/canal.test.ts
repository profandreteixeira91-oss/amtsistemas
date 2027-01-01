import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import QRCode from "qrcode";
import { qrPng, qrPngBase64 } from "../src/qr-png.ts";
import { envioDaMensagem, instanciaDaEmpresa, jidIgnorado, lerWebhook } from "../src/whatsapp.ts";
import {
  assumidaPelaEquipe,
  decidir,
  devolvidaAoRobo,
  pausaAte,
  precisaResposta,
  situacaoDaConversa,
  MAX_ATRASO_MIN,
} from "../src/conversa.ts";
import { formatarTelefone } from "../src/texto.ts";
import { estadoInicial, type Estado } from "../src/motor.ts";

// ---------- PNG do QR ----------

function lerPng(bytes: Uint8Array) {
  const b = Buffer.from(bytes);
  assert.deepEqual([...b.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  let i = 8;
  const blocos: { tipo: string; dados: Buffer }[] = [];
  while (i < b.length) {
    const tam = b.readUInt32BE(i);
    const tipo = b.subarray(i + 4, i + 8).toString("latin1");
    blocos.push({ tipo, dados: b.subarray(i + 8, i + 8 + tam) });
    i += 12 + tam;
  }
  return blocos;
}

test("qrPng: PNG válido em cinza com os módulos do QR e margem de 4", async () => {
  const texto = "00020126330014br.gov.bcb.pix0111123456789095204000053039865802BR";
  const escala = 4;
  const blocos = lerPng(await qrPng(texto, escala));
  assert.deepEqual(
    blocos.map((x) => x.tipo),
    ["IHDR", "IDAT", "IEND"],
  );
  const ihdr = blocos[0].dados;
  const lado = ihdr.readUInt32BE(0);
  assert.equal(ihdr.readUInt32BE(4), lado);
  assert.equal(ihdr[8], 8); // bits
  assert.equal(ihdr[9], 0); // cinza
  const qr = QRCode.create(texto, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  assert.equal(lado, (n + 8) * escala);
  const px = inflateSync(blocos[1].dados);
  assert.equal(px.length, lado * (lado + 1));
  const pixel = (x: number, y: number) => px[y * (lado + 1) + 1 + x];
  assert.equal(pixel(0, 0), 255); // margem branca
  for (const [mx, my] of [
    [0, 0],
    [3, 3],
    [n - 1, 0],
    [7, 7],
    [Math.floor(n / 2), Math.floor(n / 2)],
  ]) {
    const esperado = qr.modules.get(my, mx) ? 0 : 255;
    assert.equal(
      pixel((mx + 4) * escala + 1, (my + 4) * escala + 1),
      esperado,
      `módulo ${mx},${my}`,
    );
  }
});

test("qrPngBase64 devolve base64 puro (sem data:)", async () => {
  const b = await qrPngBase64("teste");
  assert.match(b, /^iVBORw0KGgo[A-Za-z0-9+/=]+$/);
});

// ---------- webhook da Evolution ----------

const upsert = (data: unknown, event = "messages.upsert") => ({ event, instance: "atd-x", data });

test("lerWebhook: mensagem de texto do cliente", () => {
  const [m] = lerWebhook(
    upsert({
      key: { remoteJid: "5582999998888@s.whatsapp.net", fromMe: false, id: "ABC" },
      pushName: "Maria",
      message: { conversation: "Oi, tem vaga?" },
      messageType: "conversation",
      messageTimestamp: 1766750000,
    }),
  );
  assert.ok(m && m.evento === "mensagem");
  assert.equal(m.id, "ABC");
  assert.equal(m.jid, "5582999998888@s.whatsapp.net");
  assert.equal(m.telefone, "5582999998888");
  assert.equal(m.nome, "Maria");
  assert.equal(m.deMim, false);
  assert.equal(m.tipo, "texto");
  assert.equal(m.texto, "Oi, tem vaga?");
  assert.equal(m.recebidaEm.getTime(), 1766750000 * 1000);
});

test("lerWebhook: @lid responde no lid e pega o telefone do remoteJidAlt", () => {
  const [m] = lerWebhook(
    upsert({
      key: {
        remoteJid: "123456789012345@lid",
        remoteJidAlt: "5582988887777@s.whatsapp.net",
        fromMe: false,
        id: "L1",
      },
      message: { extendedTextMessage: { text: "1" } },
      messageTimestamp: 1766750000,
    }),
  );
  assert.ok(m && m.evento === "mensagem");
  assert.equal(m.jid, "123456789012345@lid");
  assert.equal(m.telefone, "5582988887777");
  assert.equal(m.texto, "1");
});

test("lerWebhook: legenda de imagem, nome 'Você' e evento em maiúsculas", () => {
  const [m] = lerWebhook(
    upsert(
      {
        key: { remoteJid: "5582999998888@s.whatsapp.net", fromMe: true, id: "F1" },
        pushName: "Você",
        message: { imageMessage: { caption: "foto do quarto" } },
        messageType: "imageMessage",
      },
      "MESSAGES_UPSERT",
    ),
  );
  assert.ok(m && m.evento === "mensagem");
  assert.equal(m.deMim, true);
  assert.equal(m.nome, null);
  assert.equal(m.tipo, "imagem");
  assert.equal(m.texto, "foto do quarto");
});

test("lerWebhook: ignora grupos, status, reações e eventos sem instância", () => {
  const base = { messageTimestamp: 1766750000, message: { conversation: "x" } };
  assert.equal(lerWebhook(upsert({ ...base, key: { remoteJid: "1203@g.us", id: "G" } })).length, 0);
  assert.equal(
    lerWebhook(upsert({ ...base, key: { remoteJid: "status@broadcast", id: "S" } })).length,
    0,
  );
  assert.equal(
    lerWebhook(
      upsert({
        key: { remoteJid: "5582999998888@s.whatsapp.net", id: "R" },
        message: { reactionMessage: { text: "👍" } },
        messageType: "reactionMessage",
      }),
    ).length,
    0,
  );
  assert.equal(lerWebhook({ event: "messages.upsert", data: {} }).length, 0);
  assert.equal(lerWebhook(upsert({}, "presence.update")).length, 0);
  assert.equal(jidIgnorado("5582999998888@s.whatsapp.net"), false);
});

test("lerWebhook: conexão aberta e fechada", () => {
  const [a] = lerWebhook({
    event: "connection.update",
    instance: "atd-x",
    data: { state: "open", wuid: "5582999998888@s.whatsapp.net" },
  });
  assert.ok(a && a.evento === "conexao");
  assert.equal(a.estado, "open");
  assert.equal(a.numero, "5582999998888");
  const [f] = lerWebhook({
    event: "connection.update",
    instance: "atd-x",
    data: { state: "close" },
  });
  assert.ok(f && f.evento === "conexao");
  assert.equal(f.estado, "close");
});

// ---------- envio ----------

const qrFalso = async (c: string) => `QR(${c})`;

test("envioDaMensagem: texto, imagem, áudio, documento, localização e QR do PIX", async () => {
  const d = "123@lid";
  const t = await envioDaMensagem("atd-x", d, { tipo: "texto", texto: "Olá" }, qrFalso);
  assert.equal(t.rota, "/message/sendText/atd-x");
  assert.deepEqual(t.corpo, { number: d, text: "Olá", delay: 600 });

  const i = await envioDaMensagem(
    "atd-x",
    d,
    { tipo: "midia", midia: { tipo: "imagem", url: "https://x/a.png" }, legenda: "Quarto" },
    qrFalso,
  );
  assert.equal(i.rota, "/message/sendMedia/atd-x");
  assert.equal(i.corpo.mediatype, "image");
  assert.equal(i.corpo.mimetype, "image/png");
  assert.equal(i.corpo.caption, "Quarto");
  assert.equal(i.tipo, "imagem");

  const a = await envioDaMensagem(
    "atd-x",
    d,
    { tipo: "midia", midia: { tipo: "audio", url: "https://x/a.ogg" } },
    qrFalso,
  );
  assert.equal(a.rota, "/message/sendWhatsAppAudio/atd-x");
  assert.equal(a.corpo.audio, "https://x/a.ogg");

  const doc = await envioDaMensagem(
    "atd-x",
    d,
    {
      tipo: "midia",
      midia: { tipo: "documento", url: "https://x/cardapio.pdf", nome: "Cardápio.pdf" },
    },
    qrFalso,
  );
  assert.equal(doc.corpo.mediatype, "document");
  assert.equal(doc.corpo.fileName, "Cardápio.pdf");
  assert.equal(doc.tipo, "documento");

  const l = await envioDaMensagem(
    "atd-x",
    d,
    { tipo: "localizacao", localizacao: { latitude: -9.26, longitude: -35.37, nome: "Pousada" } },
    qrFalso,
  );
  assert.equal(l.rota, "/message/sendLocation/atd-x");
  assert.equal(l.corpo.latitude, -9.26);

  const p = await envioDaMensagem(
    "atd-x",
    d,
    { tipo: "pix_qr", copiaECola: "000201...", legenda: "QR Code do PIX" },
    qrFalso,
  );
  assert.equal(p.rota, "/message/sendMedia/atd-x");
  assert.equal(p.corpo.media, "QR(000201...)");
  assert.equal(p.corpo.mimetype, "image/png");
  assert.equal(p.tipo, "imagem");
});

test("instanciaDaEmpresa", () => {
  assert.equal(instanciaDaEmpresa("abc"), "atd-abc");
});

// ---------- quando o robô responde ----------

const agora = new Date("2026-12-26T15:00:00Z");
const recente = { recebidaEm: new Date(agora.getTime() - 10_000) };

test("decidir: assinatura bloqueada e mensagem antiga não respondem", () => {
  assert.deepEqual(decidir(null, recente, agora, false), {
    responder: false,
    motivo: "assinatura",
  });
  const velha = { recebidaEm: new Date(agora.getTime() - (MAX_ATRASO_MIN + 1) * 60_000) };
  assert.deepEqual(decidir(null, velha, agora, true), { responder: false, motivo: "atrasada" });
});

test("decidir: conversa nova ou com estado inválido começa do zero", () => {
  assert.deepEqual(decidir(null, recente, agora, true), { responder: true, estado: null });
  assert.deepEqual(
    decidir({ estado: {}, status: "encerrada", roboPausadoAte: null }, recente, agora, true),
    { responder: true, estado: null },
  );
});

test("decidir: equipe com pausa no prazo segura o robô; passou, volta do Início guardando o que sabia", () => {
  const estado: Estado = {
    ...estadoInicial(agora),
    status: "humano",
    fluxoId: "f1",
    variaveis: { data: "amanhã" },
    etiquetas: ["reserva"],
  };
  const pausado = {
    estado,
    status: "humano" as const,
    roboPausadoAte: new Date(agora.getTime() + 3600_000).toISOString(),
  };
  assert.deepEqual(decidir(pausado, recente, agora, true), { responder: false, motivo: "equipe" });

  const passou = { ...pausado, roboPausadoAte: new Date(agora.getTime() - 1000).toISOString() };
  const d = decidir(passou, recente, agora, true);
  assert.ok(d.responder);
  assert.ok(d.estado);
  assert.equal(d.estado.status, "encerrada");
  assert.equal(d.estado.fluxoId, null);
  assert.deepEqual(d.estado.variaveis, { data: "amanhã" });
  assert.deepEqual(d.estado.etiquetas, ["reserva"]);
});

test("decidir: conversa do robô segue com o estado salvo", () => {
  const estado: Estado = { ...estadoInicial(agora), status: "robo", fluxoId: "f1" };
  const d = decidir({ estado, status: "robo", roboPausadoAte: null }, recente, agora, true);
  assert.deepEqual(d, { responder: true, estado });
});

test("pausaAte e assumidaPelaEquipe", () => {
  assert.equal(pausaAte(agora, 12), "2026-12-27T03:00:00.000Z");
  const e = assumidaPelaEquipe(
    {
      ...estadoInicial(agora),
      status: "robo",
      aguardando: { blocoId: "m", tipo: "menu", tentativas: 1 },
      etiquetas: ["x"],
    },
    agora,
  );
  assert.equal(e.status, "humano");
  assert.equal(e.aguardando, null);
  assert.deepEqual(e.etiquetas, ["x"]);
  assert.equal(assumidaPelaEquipe(null, agora).status, "humano");
});

// ---------- caixa de conversas ----------

test("situacaoDaConversa: equipe só com pausa no prazo", () => {
  const ate = new Date(agora.getTime() + 3600_000).toISOString();
  assert.deepEqual(situacaoDaConversa({ status: "humano", roboPausadoAte: ate }, agora), {
    tipo: "equipe",
    ate,
  });
  const vencida = new Date(agora.getTime() - 1).toISOString();
  assert.deepEqual(situacaoDaConversa({ status: "humano", roboPausadoAte: vencida }, agora), {
    tipo: "robo",
  });
  assert.deepEqual(situacaoDaConversa({ status: "robo", roboPausadoAte: ate }, agora), {
    tipo: "robo",
  });
  assert.deepEqual(situacaoDaConversa({ status: "humano", roboPausadoAte: null }, agora), {
    tipo: "robo",
  });
});

test("precisaResposta: com a equipe e a última mensagem é do cliente", () => {
  const c = { status: "humano", roboPausadoAte: new Date(agora.getTime() + 60_000).toISOString() };
  assert.equal(precisaResposta(c, "cliente", agora), true);
  assert.equal(precisaResposta(c, "equipe", agora), false);
  assert.equal(precisaResposta({ status: "robo", roboPausadoAte: null }, "cliente", agora), false);
});

test("devolvidaAoRobo: volta ao Início guardando variáveis e etiquetas", () => {
  const e = devolvidaAoRobo(
    {
      ...estadoInicial(agora),
      status: "humano",
      fluxoId: "f1",
      aguardando: { blocoId: "p", tipo: "pergunta", tentativas: 0 },
      variaveis: { data: "sábado" },
      etiquetas: ["reserva"],
    },
    agora,
  );
  assert.equal(e.status, "encerrada");
  assert.equal(e.fluxoId, null);
  assert.equal(e.aguardando, null);
  assert.deepEqual(e.variaveis, { data: "sábado" });
  assert.deepEqual(e.etiquetas, ["reserva"]);
  assert.deepEqual(devolvidaAoRobo(null, agora).etiquetas, []);
  // A próxima mensagem do cliente é respondida pelo robô.
  assert.ok(
    decidir({ estado: e, status: "encerrada", roboPausadoAte: null }, recente, agora, true)
      .responder,
  );
});

test("formatarTelefone", () => {
  assert.equal(formatarTelefone("5582999998888"), "(82) 99999-8888");
  assert.equal(formatarTelefone("558233334444"), "(82) 3333-4444");
  assert.equal(formatarTelefone("14155550100"), "+14155550100");
  assert.equal(formatarTelefone(null), "");
});
