// AMT Assist — WhatsApp pela Evolution API (v2): leitura do webhook e o que enviar para cada mensagem do robô.
// Funções puras (sem rede): o servidor (`whatsapp.server.ts`) busca, grava e envia.
// O WhatsApp às vezes identifica o contato por um código de privacidade (…@lid) em vez do telefone: o destino das
// respostas é sempre o `remoteJid` que chegou; o telefone, quando vier, fica só para mostrar.
import type { MensagemCanal } from "./saida.ts";

export type TipoEntrada =
  "texto" | "imagem" | "video" | "audio" | "documento" | "localizacao" | "outro";

export type MensagemRecebida = {
  evento: "mensagem";
  instancia: string;
  id: string;
  /** Destino para responder (telefone@s.whatsapp.net ou …@lid). */
  jid: string;
  telefone: string | null;
  deMim: boolean;
  nome: string | null;
  tipo: TipoEntrada;
  texto: string;
  recebidaEm: Date;
};

export type ConexaoAtualizada = {
  evento: "conexao";
  instancia: string;
  estado: "open" | "connecting" | "close";
  /** Número conectado, quando a Evolution manda (wuid). */
  numero: string | null;
};

/** Grupos, status, canais e listas de transmissão: o robô nunca responde. */
export function jidIgnorado(jid: string): boolean {
  return !jid || /@(g\.us|broadcast|newsletter)$/.test(jid) || jid === "status@broadcast";
}

function telefoneDoJid(jid: unknown): string | null {
  if (typeof jid !== "string" || !jid.endsWith("@s.whatsapp.net")) return null;
  const d = jid.split("@")[0].split(":")[0].replace(/\D/g, "");
  return d.length >= 10 && d.length <= 15 ? d : null;
}

type Bruto = Record<string, unknown> & { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any -- formato livre da Evolution

function textoDe(m: Bruto | undefined): string | null {
  if (!m) return null;
  return (
    m.conversation ??
    m.extendedTextMessage?.text ??
    m.imageMessage?.caption ??
    m.videoMessage?.caption ??
    m.documentMessage?.caption ??
    m.documentWithCaptionMessage?.message?.documentMessage?.caption ??
    m.buttonsResponseMessage?.selectedDisplayText ??
    m.templateButtonReplyMessage?.selectedDisplayText ??
    m.listResponseMessage?.title ??
    null
  );
}

const TIPOS: Record<string, TipoEntrada> = {
  conversation: "texto",
  extendedTextMessage: "texto",
  buttonsResponseMessage: "texto",
  templateButtonReplyMessage: "texto",
  listResponseMessage: "texto",
  imageMessage: "imagem",
  videoMessage: "video",
  audioMessage: "audio",
  documentMessage: "documento",
  documentWithCaptionMessage: "documento",
  locationMessage: "localizacao",
};

/** Mensagens de sistema do WhatsApp (reação, edição, apagou…): não são conversa. */
const IGNORAR = new Set([
  "protocolMessage",
  "reactionMessage",
  "senderKeyDistributionMessage",
  "messageContextInfo",
  "editedMessage",
  "pollUpdateMessage",
]);

function lerMensagem(instancia: string, raw: Bruto): MensagemRecebida | null {
  const key = (raw?.key ?? {}) as Bruto;
  const id = typeof key.id === "string" ? key.id : null;
  const jid = typeof key.remoteJid === "string" ? key.remoteJid : "";
  if (!id || jidIgnorado(jid)) return null;
  const m = (raw.message ?? {}) as Bruto;
  const tipoBruto: string =
    raw.messageType ??
    Object.keys(m).find((k) => k.endsWith("Message") || k === "conversation") ??
    "";
  if (!tipoBruto || IGNORAR.has(tipoBruto)) return null;
  const deMim = !!key.fromMe;
  const alt = [key.remoteJidAlt, key.senderPn].find(
    (j) => typeof j === "string" && j.endsWith("@s.whatsapp.net"),
  );
  const ts = Number(raw.messageTimestamp ?? 0);
  const nome =
    !deMim && typeof raw.pushName === "string" && raw.pushName.trim() && raw.pushName !== "Você"
      ? raw.pushName.trim().slice(0, 120)
      : null;
  return {
    evento: "mensagem",
    instancia,
    id,
    jid,
    telefone: telefoneDoJid(jid) ?? telefoneDoJid(alt),
    deMim,
    nome,
    tipo: TIPOS[tipoBruto] ?? "outro",
    texto: String(textoDe(m) ?? "").slice(0, 4000),
    recebidaEm: new Date(ts > 0 ? (ts > 1e12 ? ts : ts * 1000) : Date.now()),
  };
}

/** Evento do webhook → o que interessa ao atendimento (mensagens e conexão). O resto é ignorado. */
export function lerWebhook(payload: unknown): (MensagemRecebida | ConexaoAtualizada)[] {
  const p = (payload ?? {}) as Bruto;
  const evento = String(p.event ?? "")
    .toLowerCase()
    .replace(/_/g, ".");
  const instancia = typeof p.instance === "string" ? p.instance : "";
  if (!instancia) return [];
  const itens: Bruto[] = Array.isArray(p.data) ? p.data : p.data ? [p.data] : [];
  if (evento === "messages.upsert") {
    return itens
      .map((raw) => lerMensagem(instancia, raw))
      .filter((x): x is MensagemRecebida => !!x);
  }
  if (evento === "connection.update") {
    const d = itens[0] ?? {};
    const s = String(d.state ?? d.connection ?? "").toLowerCase();
    const estado = s === "open" ? "open" : s === "connecting" ? "connecting" : "close";
    const numero =
      String(d.wuid ?? "")
        .split("@")[0]
        .split(":")[0]
        .replace(/\D/g, "") || null;
    return [{ evento: "conexao", instancia, estado, numero }];
  }
  return [];
}

// ---------- envio ----------

export type EnvioEvolution = {
  rota: string;
  corpo: Record<string, unknown>;
  tipo: TipoEntrada;
  texto: string | null;
};

const MIME_IMAGEM: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function extensao(url: string): string {
  return (url.split("?")[0].split(".").pop() ?? "").toLowerCase();
}

/**
 * Mensagem do robô → chamada da Evolution. `qrBase64` gera o PNG do QR do PIX (fica fora daqui porque é assíncrono).
 * `atraso` mostra "digitando…" antes de cada mensagem (ms).
 */
export async function envioDaMensagem(
  instancia: string,
  destino: string,
  m: MensagemCanal,
  qrBase64: (codigo: string) => Promise<string>,
  atraso = 600,
): Promise<EnvioEvolution> {
  const rota = (r: string) => `/message/${r}/${encodeURIComponent(instancia)}`;
  switch (m.tipo) {
    case "texto":
      return {
        rota: rota("sendText"),
        corpo: { number: destino, text: m.texto, delay: atraso },
        tipo: "texto",
        texto: m.texto,
      };
    case "midia": {
      const { midia } = m;
      if (midia.tipo === "audio")
        return {
          rota: rota("sendWhatsAppAudio"),
          corpo: { number: destino, audio: midia.url, delay: atraso },
          tipo: "audio",
          texto: null,
        };
      const ext = extensao(midia.url);
      const mimetype =
        midia.tipo === "imagem"
          ? (MIME_IMAGEM[ext] ?? "image/jpeg")
          : midia.tipo === "video"
            ? "video/mp4"
            : "application/pdf";
      const mediatype =
        midia.tipo === "imagem" ? "image" : midia.tipo === "video" ? "video" : "document";
      return {
        rota: rota("sendMedia"),
        corpo: {
          number: destino,
          mediatype,
          mimetype,
          media: midia.url,
          fileName: midia.nome ?? `arquivo.${ext || (mediatype === "document" ? "pdf" : "jpg")}`,
          caption: m.legenda ?? "",
          delay: atraso,
        },
        tipo: midia.tipo,
        texto: m.legenda ?? null,
      };
    }
    case "localizacao":
      return {
        rota: rota("sendLocation"),
        corpo: {
          number: destino,
          latitude: m.localizacao.latitude,
          longitude: m.localizacao.longitude,
          name: m.localizacao.nome ?? "",
          address: m.localizacao.endereco ?? "",
          delay: atraso,
        },
        tipo: "localizacao",
        texto: m.localizacao.nome ?? null,
      };
    case "pix_qr":
      return {
        rota: rota("sendMedia"),
        corpo: {
          number: destino,
          mediatype: "image",
          mimetype: "image/png",
          media: await qrBase64(m.copiaECola),
          fileName: "pix.png",
          caption: m.legenda,
          delay: atraso,
        },
        tipo: "imagem",
        texto: m.legenda,
      };
  }
}

/** Nome da instância da Evolution da empresa (uma por empresa). */
export function instanciaDaEmpresa(empresaId: string): string {
  return `atd-${empresaId}`;
}
