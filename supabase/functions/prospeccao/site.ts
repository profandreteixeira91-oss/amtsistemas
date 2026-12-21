// Situação do site da empresa (orientações do dono em 21/12/2026): um GET só da página inicial, com tempo curto e
// user-agent identificável; nunca rastreia além dela. "rede_social": o "site" é Instagram, Linktree, WhatsApp etc.

import type { SituacaoSite } from "./pontuacao.ts";

/** Links que não contam como site próprio. */
export const SOCIAL_RE =
  /(instagram\.com|facebook\.com|fb\.com|linktr\.ee|wa\.me|whatsapp\.com|linkedin\.com|tiktok\.com|youtube\.com|google\.com|business\.site|goo\.gl|bit\.ly|ifood\.com\.br|beacons\.ai|bio\.link|linkbio|taplink|campsite\.bio)/i;

const PARKED_RE = /domain (is )?for sale|dom[ií]nio (est[aá] )?(a|à) venda|dom[ií]nio expirado|this domain (has expired|may be for sale)|sedoparking|parkingcrew|buy this domain/i;

const UA = "Mozilla/5.0 (compatible; AMT-Sistemas-Prospeccao/1.0; +https://amtsistemas.com.br)";

/** Classifica o endereço: sem_site (vazio), rede_social, quebrado (erro, fora do ar, domínio à venda), fraco ou ok. */
export async function checkSite(url: string | null | undefined, timeoutMs = 8000): Promise<SituacaoSite> {
  const raw = (url ?? "").trim();
  if (!raw) return "sem_site";
  if (SOCIAL_RE.test(raw)) return "rede_social";
  const start = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  try {
    const res = await fetch(start, { redirect: "follow", headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 400) {
      await res.body?.cancel();
      return "quebrado";
    }
    const final = res.url || start;
    if (SOCIAL_RE.test(final)) {
      await res.body?.cancel();
      return "rede_social";
    }
    const html = (await res.text()).slice(0, 400_000);
    if (html.trim().length < 200 || PARKED_RE.test(html)) return "quebrado";
    const https = final.toLowerCase().startsWith("https://");
    const responsivo = /<meta[^>]+name=["']?viewport/i.test(html);
    return https && responsivo ? "ok" : "fraco";
  } catch {
    return "quebrado";
  }
}
