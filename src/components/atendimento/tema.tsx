// AMT Assist — tema claro, escuro ou do sistema. A escolha fica no navegador (localStorage `atd-tema`) e vale só
// dentro de /atendimento: o <html> ganha `atd` + `dark` ou `atd-claro` (tokens em styles.css) e perde ao sair.
// O script de __root.tsx (SCRIPT_TEMA_ATD) aplica antes de pintar, para a tela não piscar no tema errado.
import { useCallback, useEffect, useSyncExternalStore } from "react";

export type TemaAtd = "claro" | "escuro" | "sistema";

const CHAVE = "atd-tema";
const EVENTO = "atd-tema";
const CONSULTA_ESCURO = "(prefers-color-scheme: dark)";

/** Roda no <head> antes da página aparecer (mesma regra de `escuroDe`). */
export const SCRIPT_TEMA_ATD = `(function(){try{if(location.pathname.indexOf('/atendimento')!==0)return;var t=localStorage.getItem('${CHAVE}');var e=t==='escuro'||(t!=='claro'&&matchMedia('${CONSULTA_ESCURO}').matches);var c=document.documentElement.classList;c.add('atd');c.add(e?'dark':'atd-claro');}catch(_){}})();`;

function lerTema(): TemaAtd {
  if (typeof window === "undefined") return "sistema";
  try {
    const t = localStorage.getItem(CHAVE);
    return t === "claro" || t === "escuro" ? t : "sistema";
  } catch {
    return "sistema";
  }
}

function sistemaEscuro(): boolean {
  return typeof window !== "undefined" && window.matchMedia(CONSULTA_ESCURO).matches;
}

function escuroDe(tema: TemaAtd): boolean {
  return tema === "escuro" || (tema === "sistema" && sistemaEscuro());
}

function aplicar(tema: TemaAtd) {
  const c = document.documentElement.classList;
  const escuro = escuroDe(tema);
  c.add("atd");
  c.toggle("dark", escuro);
  c.toggle("atd-claro", !escuro);
}

function assinar(avisar: () => void) {
  const mq = window.matchMedia(CONSULTA_ESCURO);
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  mq.addEventListener("change", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
    mq.removeEventListener("change", avisar);
  };
}

/** Tema escolhido e se a tela está escura agora. */
export function useTemaAtd() {
  const tema = useSyncExternalStore(assinar, lerTema, () => "sistema" as TemaAtd);
  const escuro = useSyncExternalStore(
    assinar,
    () => escuroDe(lerTema()),
    () => true,
  );
  const mudar = useCallback((t: TemaAtd) => {
    try {
      if (t === "sistema") localStorage.removeItem(CHAVE);
      else localStorage.setItem(CHAVE, t);
    } catch {
      // navegador sem armazenamento: vale só nesta visita
    }
    aplicar(t);
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return { tema, escuro, mudar };
}

/** Fica no layout de /atendimento: aplica o tema, segue o sistema e limpa ao sair da área. */
export function AplicarTemaAtd() {
  const { tema, escuro } = useTemaAtd();
  useEffect(() => {
    aplicar(tema);
  }, [tema, escuro]);
  useEffect(
    () => () => {
      document.documentElement.classList.remove("atd", "dark", "atd-claro");
    },
    [],
  );
  return null;
}
