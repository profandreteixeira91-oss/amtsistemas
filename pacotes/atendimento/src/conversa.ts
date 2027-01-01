// AMT Assist — quando o robô responde numa conversa real (WhatsApp/Instagram). Função pura; o servidor só aplica.
// - Assinatura bloqueada: o robô não responde (as mensagens continuam gravadas para a equipe).
// - Mensagem antiga (o número reconectou e o WhatsApp entregou o atraso): não responde.
// - Conversa com a equipe (o robô transferiu ou alguém respondeu pelo celular): o robô fica pausado até
//   `robo_pausado_ate`; passou, a próxima mensagem do cliente recomeça pelo Início.
import { estadoInicial, type Estado } from "./motor.ts";

export const MAX_ATRASO_MIN = 15;

export type SituacaoConversa = {
  estado: unknown;
  status: "robo" | "humano" | "encerrada";
  roboPausadoAte: string | null;
};

export type Decisao =
  | { responder: true; estado: Estado | null }
  | { responder: false; motivo: "assinatura" | "atrasada" | "equipe" };

function estadoValido(v: unknown): Estado | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Partial<Estado>;
  if (!e.status || !e.atualizadoEm || !e.variaveis || !Array.isArray(e.etiquetas)) return null;
  return e as Estado;
}

export function decidir(
  c: SituacaoConversa | null,
  entrada: { recebidaEm: Date },
  agora: Date,
  acessoLiberado: boolean,
): Decisao {
  if (!acessoLiberado) return { responder: false, motivo: "assinatura" };
  if (agora.getTime() - entrada.recebidaEm.getTime() > MAX_ATRASO_MIN * 60_000)
    return { responder: false, motivo: "atrasada" };
  if (!c) return { responder: true, estado: null };
  const estado = estadoValido(c.estado);
  if (c.status === "humano") {
    const ate = c.roboPausadoAte ? Date.parse(c.roboPausadoAte) : NaN;
    if (Number.isFinite(ate) && ate > agora.getTime())
      return { responder: false, motivo: "equipe" };
    // A pausa acabou: o robô volta, do Início, guardando o que já sabia do cliente.
    return {
      responder: true,
      estado: {
        ...estadoInicial(agora),
        variaveis: estado?.variaveis ?? {},
        etiquetas: estado?.etiquetas ?? [],
      },
    };
  }
  return { responder: true, estado };
}

/** Até quando o robô fica pausado depois de passar para a equipe. */
export function pausaAte(agora: Date, horas: number): string {
  return new Date(agora.getTime() + horas * 3600_000).toISOString();
}

/** A equipe respondeu pelo celular: a conversa passa para a equipe, guardando o estado do robô. */
export function assumidaPelaEquipe(estado: unknown, agora: Date): Estado {
  const e = estadoValido(estado) ?? estadoInicial(agora);
  return { ...e, status: "humano", aguardando: null, atualizadoEm: agora.toISOString() };
}

/** A equipe devolveu ao robô: a próxima mensagem do cliente começa pelo Início, guardando o que já sabia. */
export function devolvidaAoRobo(estado: unknown, agora: Date): Estado {
  const e = estadoValido(estado);
  return { ...estadoInicial(agora), variaveis: e?.variaveis ?? {}, etiquetas: e?.etiquetas ?? [] };
}

export type Situacao =
  /** O robô responde a próxima mensagem. */
  | { tipo: "robo" }
  /** A equipe está atendendo; o robô volta sozinho em `ate`. */
  | { tipo: "equipe"; ate: string };

/** Como a conversa está agora, para a caixa de conversas (a pausa vencida já conta como robô). */
export function situacaoDaConversa(
  c: { status: string; roboPausadoAte: string | null },
  agora: Date,
): Situacao {
  if (c.status !== "humano" || !c.roboPausadoAte) return { tipo: "robo" };
  const ate = Date.parse(c.roboPausadoAte);
  return Number.isFinite(ate) && ate > agora.getTime()
    ? { tipo: "equipe", ate: c.roboPausadoAte }
    : { tipo: "robo" };
}

/** Na caixa "Para responder": a equipe está com a conversa e a última mensagem é do cliente. */
export function precisaResposta(
  c: { status: string; roboPausadoAte: string | null },
  ultimaOrigem: "cliente" | "robo" | "equipe" | null,
  agora: Date,
): boolean {
  return situacaoDaConversa(c, agora).tipo === "equipe" && ultimaOrigem === "cliente";
}
