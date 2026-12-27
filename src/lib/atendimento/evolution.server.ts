// AMT Assist — chamadas à Evolution API (só no servidor). Segredos no Worker: EVOLUTION_API_URL e EVOLUTION_API_KEY
// (painel da Cloudflare, tipo Secret; nunca no wrangler.jsonc nem com VITE_). ATD_PUBLIC_URL muda o endereço do
// webhook (padrão https://amtsistemas.com.br), para testar em outro domínio.

const TEMPO_MS = 20_000;
export const EVENTOS_WEBHOOK = ["MESSAGES_UPSERT", "CONNECTION_UPDATE"];

export class ErroEvolution extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroEvolution";
  }
}

export function configEvolution(): { url: string; apiKey: string } | null {
  const url = process.env.EVOLUTION_API_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();
  return url && apiKey ? { url, apiKey } : null;
}

export function urlPublica(): string {
  return (process.env.ATD_PUBLIC_URL?.trim() || "https://amtsistemas.com.br").replace(/\/+$/, "");
}

export async function evo<T = unknown>(
  metodo: string,
  caminho: string,
  corpo?: unknown,
): Promise<T> {
  const cfg = configEvolution();
  if (!cfg) throw new ErroEvolution(503, "O servidor do WhatsApp ainda não está configurado.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TEMPO_MS);
  try {
    const res = await fetch(cfg.url + caminho, {
      method: metodo,
      headers: {
        apikey: cfg.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    const texto = await res.text();
    let dados: unknown = null;
    try {
      dados = texto ? JSON.parse(texto) : null;
    } catch {
      dados = { message: texto.slice(0, 300) };
    }
    if (!res.ok) {
      const d = dados as { response?: { message?: unknown }; message?: unknown } | null;
      const msg = d?.response?.message ?? d?.message ?? `Evolution ${res.status}`;
      throw new ErroEvolution(res.status, Array.isArray(msg) ? msg.join("; ") : String(msg));
    }
    return dados as T;
  } catch (e) {
    if (e instanceof ErroEvolution) throw e;
    const nome = (e as { name?: string })?.name;
    throw new ErroEvolution(
      502,
      nome === "AbortError" ? "O servidor do WhatsApp não respondeu a tempo." : String(e),
    );
  } finally {
    clearTimeout(timer);
  }
}

const enc = encodeURIComponent;

export type EstadoInstancia = "open" | "connecting" | "close";

/** Estado da instância, ou `null` se ela não existe. */
export async function estadoInstancia(instancia: string): Promise<EstadoInstancia | null> {
  try {
    const r = await evo<{ instance?: { state?: string }; state?: string }>(
      "GET",
      `/instance/connectionState/${enc(instancia)}`,
    );
    const s = String(r?.instance?.state ?? r?.state ?? "close").toLowerCase();
    return s === "open" ? "open" : s === "connecting" ? "connecting" : "close";
  } catch (e) {
    if (e instanceof ErroEvolution && e.status === 404) return null;
    throw e;
  }
}

/** Número e nome do perfil conectados na instância. */
export async function infoInstancia(
  instancia: string,
): Promise<{ numero: string | null; perfil: string | null }> {
  const r = await evo<unknown>("GET", `/instance/fetchInstances?instanceName=${enc(instancia)}`);
  const lista = (Array.isArray(r) ? r : r ? [r] : []) as Record<string, unknown>[];
  const linha = (lista.find(
    (x) => (x?.name ?? (x?.instance as Record<string, unknown>)?.instanceName) === instancia,
  ) ??
    lista[0] ??
    {}) as Record<string, unknown>;
  const inst = ((linha.instance as Record<string, unknown>) ?? linha) as Record<string, unknown>;
  const numero = String(inst.ownerJid ?? inst.owner ?? inst.number ?? "")
    .split("@")[0]
    .replace(/\D/g, "");
  return {
    numero: numero || null,
    perfil: typeof inst.profileName === "string" ? inst.profileName : null,
  };
}

function lerQr(raw: unknown): { qr: string | null; codigo: string | null } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const q = ((r.qrcode as Record<string, unknown>) ?? r) as Record<string, unknown>;
  const b = typeof q.base64 === "string" && q.base64 ? q.base64 : null;
  return {
    qr: b && !b.startsWith("data:") ? `data:image/png;base64,${b}` : b,
    codigo: typeof q.pairingCode === "string" && q.pairingCode ? q.pairingCode : null,
  };
}

export async function configurarWebhook(instancia: string, url: string, token: string) {
  await evo("POST", `/webhook/set/${enc(instancia)}`, {
    webhook: {
      enabled: true,
      url,
      headers: { "x-atd-token": token },
      byEvents: false,
      base64: false,
      events: EVENTOS_WEBHOOK,
    },
  });
}

/**
 * Começa a conexão: sem `numero` devolve o QR Code; com `numero` (DDI+DDD+número), o código de pareamento (na v2 o
 * código só sai para instância criada já com o número, por isso ela é recriada). Sempre (re)configura o webhook.
 */
export async function iniciarConexao(
  instancia: string,
  webhook: { url: string; token: string },
  numero: string | null,
): Promise<{ qr: string | null; codigo: string | null }> {
  const estado = await estadoInstancia(instancia);
  if (estado === "open") throw new ErroEvolution(409, "Este WhatsApp já está conectado.");
  const criar = (extra: Record<string, unknown>) =>
    evo("POST", "/instance/create", {
      instanceName: instancia,
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
      groupsIgnore: true,
      rejectCall: false,
      alwaysOnline: false,
      readMessages: false,
      readStatus: false,
      syncFullHistory: false,
      ...extra,
    });
  let resultado: { qr: string | null; codigo: string | null } = { qr: null, codigo: null };
  if (numero) {
    if (estado !== null)
      await evo("DELETE", `/instance/delete/${enc(instancia)}`).catch(() => undefined);
    resultado = lerQr(await criar({ number: numero }));
    await configurarWebhook(instancia, webhook.url, webhook.token);
    if (!resultado.codigo)
      resultado = lerQr(
        await evo("GET", `/instance/connect/${enc(instancia)}?number=${enc(numero)}`),
      );
    return resultado;
  }
  if (estado === null) resultado = lerQr(await criar({}));
  await configurarWebhook(instancia, webhook.url, webhook.token);
  if (!resultado.qr) resultado = lerQr(await evo("GET", `/instance/connect/${enc(instancia)}`));
  return resultado;
}

/** Desconecta o número e apaga a instância (as conversas gravadas ficam). */
export async function removerInstancia(instancia: string) {
  await evo("DELETE", `/instance/logout/${enc(instancia)}`).catch(() => undefined);
  await evo("DELETE", `/instance/delete/${enc(instancia)}`).catch((e) => {
    if (!(e instanceof ErroEvolution && e.status === 404)) throw e;
  });
}

/** Envia e devolve o id da mensagem no WhatsApp (para não confundir com a equipe escrevendo pelo celular). */
export async function enviar(rota: string, corpo: Record<string, unknown>): Promise<string | null> {
  const r = await evo<{ key?: { id?: string } }>("POST", rota, corpo);
  return typeof r?.key?.id === "string" ? r.key.id : null;
}
