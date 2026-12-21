// Aquecimento da prospecção (decisão do dono em 21/12/2026): o número do suporte e a conta do Gmail começam devagar e
// chegam ao limite do dia (prospeccao_config) em 3 semanas, para não cair em spam nem em bloqueio.

const TZ = "America/Sao_Paulo";

type Limits = { limite_whatsapp_dia: number; limite_email_dia: number; aquecimento_inicio: string | null };

/** Data de hoje em Brasília (AAAA-MM-DD). */
export const todayBR = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);

/**
 * Limite do dia com o aquecimento (número e Gmail começam devagar): 30% na 1ª semana a partir de aquecimento_inicio,
 * 55% na 2ª, 80% na 3ª e o limite cheio da 4ª em diante; nunca menos de 1. Sem data, o limite cheio.
 */
export function limiteDoDia(cfg: Limits, canal: "whatsapp" | "email", now = new Date()): number {
  const limite = canal === "whatsapp" ? cfg.limite_whatsapp_dia : cfg.limite_email_dia;
  if (!cfg.aquecimento_inicio || limite <= 0) return limite;
  const dias = Math.floor((Date.parse(todayBR(now)) - Date.parse(cfg.aquecimento_inicio)) / 86400000);
  const semana = Math.max(0, Math.floor(dias / 7));
  return Math.max(1, Math.min(limite, Math.round(limite * Math.min(1, 0.3 + 0.25 * semana))));
}

