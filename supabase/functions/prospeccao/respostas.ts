// Respostas à prospecção pelo WhatsApp (decisão do dono em 21/12/2026). O WhatsApp Business de muitas empresas responde
// sozinho, segundos depois da nossa mensagem (saudação, ausência, "estamos fechados"): isso não é resposta de uma pessoa
// e não pode parar os follow-ups nem virar lead. A mesma regra está no suporte do Dojo (amtdojomanager,
// supabase/functions/support-inbox/amt-sistemas.ts, isAutoReply), que não responde nem chama a equipe nesse caso.

const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Chegou antes disso depois do nosso envio: automática. */
export const AUTO_REPLY_WINDOW_S = 120;
const AUTO_REPLY_RE =
  /agradece (o seu|seu|pelo) contato|obrigad[oa] (pelo|por) (seu |o seu )?contato|seja bem[- ]?vind|bem[- ]?vindo (a|ao|à)|estamos fechad|fora do (nosso )?horario|horario de (atendimento|funcionamento)|em breve (retornaremos|responderemos|entraremos)|retornaremos (o mais breve|em breve|assim que)|mensagem automatica|resposta automatica|no momento nao (podemos|estamos)|como podemos (te )?ajudar|ja nos segue/;

export function isAutoReply(text: string | null | undefined, secondsAfterOurs: number | null): boolean {
  if (secondsAfterOurs !== null && secondsAfterOurs >= 0 && secondsAfterOurs < AUTO_REPLY_WINDOW_S) return true;
  return AUTO_REPLY_RE.test(fold(text ?? ""));
}
