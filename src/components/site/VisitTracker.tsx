import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";

import { SITE_HOST, SITE_WWW_HOST } from "@/lib/seo";
import { sitePage } from "@/lib/site-pages";

// Conta as visitas das páginas públicas do site inteiro (catálogo em src/lib/site-pages.ts; relatório em /admin ›
// Visitas): avisa /api/public/visita a cada página vista, inclusive nas trocas de página sem recarregar. Sem cookies e sem dados pessoais; navegadores onde alguém
// entrou no Control Center não contam (marca salva pelo AdminShell).
//
// Só conta visita de pessoa (a mesma regra do contador do Dojo Manager, DojoVisitTracker): a página vista fica na fila
// até o primeiro gesto de verdade (toque, clique, tecla ou roda do mouse). Movimento do mouse não serve: o Chrome
// dispara sozinho um mousemove "verdadeiro" quando a página monta debaixo do cursor. Os leitores de link da Meta e afins
// abrem a página com navegador comum (passam pelo filtro de user-agent do servidor), rodam o script e vão embora sem
// gesto: em 28/12/2026 e 02/01/2027 as "visitas" do Facebook vieram de Prineville e Dublin, centros de dados da Meta,
// duas no mesmo segundo. Navegador automatizado (`webdriver`) não conta.

export const IGNORE_VISITS_KEY = "amt-visitas-ignorar";
const HUMAN_KEY = "amt-visitas-pessoa";
const HUMAN_EVENTS = ["pointerdown", "touchstart", "keydown", "wheel"] as const;

type Landing = { referrer: string; utm_source: string; utm_medium: string; utm_campaign: string };

let firstView = true;
let lastPath = "";
let human = false;
let listening = false;
let landing: Landing | null = null;
const pending: string[] = [];

/** Origem da entrada, lida quando a página abre (a fila pode esperar o gesto e o endereço mudar). */
function readLanding(): Landing {
  const params = new URLSearchParams(window.location.search);
  return {
    referrer: document.referrer,
    utm_source:
      params.get("utm_source") ??
      (params.has("gclid") ? "google" : params.has("fbclid") ? "facebook" : ""),
    utm_medium: params.get("utm_medium") ?? (params.has("gclid") ? "cpc" : ""),
    utm_campaign: params.get("utm_campaign") ?? "",
  };
}

/** A aba já teve um gesto de pessoa (vale para as próximas páginas e recarregamentos da mesma aba). */
function knownHuman(): boolean {
  if (human) return true;
  try {
    human = sessionStorage.getItem(HUMAN_KEY) === "1";
  } catch {
    human = false;
  }
  return human;
}

function onGesture(event: Event) {
  if (!event.isTrusted || document.visibilityState !== "visible") return;
  human = true;
  try {
    sessionStorage.setItem(HUMAN_KEY, "1");
  } catch {
    // sem sessionStorage: vale só enquanto a página estiver aberta
  }
  for (const name of HUMAN_EVENTS) window.removeEventListener(name, onGesture, true);
  listening = false;
  while (pending.length) send(pending.shift()!);
}

function waitForGesture() {
  if (listening) return;
  listening = true;
  for (const name of HUMAN_EVENTS)
    window.addEventListener(name, onGesture, { capture: true, passive: true });
}

function send(path: string) {
  const origin = landing;
  landing = null;
  const body = JSON.stringify({
    path,
    entry: origin !== null,
    // Sem esta marca o servidor recusa: script antigo em cache contava leitor de link como visita.
    gesture: true,
    referrer: origin?.referrer ?? "",
    utm_source: origin?.utm_source ?? "",
    utm_medium: origin?.utm_medium ?? "",
    utm_campaign: origin?.utm_campaign ?? "",
  });
  const blob = new Blob([body], { type: "text/plain" });
  if (navigator.sendBeacon?.("/api/public/visita", blob)) return;
  void fetch("/api/public/visita", {
    method: "POST",
    body,
    keepalive: true,
    headers: { "content-type": "text/plain" },
  }).catch(() => undefined);
}

export function VisitTracker() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const host = window.location.hostname;
    if (host !== SITE_HOST && host !== SITE_WWW_HOST) return;
    const page = sitePage(pathname);
    if (!page || page.path === lastPath) return;
    try {
      if (localStorage.getItem(IGNORE_VISITS_KEY) === "1") return;
    } catch {
      // sem armazenamento: conta normalmente
    }
    if (navigator.webdriver) return;
    lastPath = page.path;
    if (firstView) {
      // Primeira página desta carga: a origem (UTM, site de onde veio) é lida agora, antes de a navegação trocar o
      // endereço, e vai junto quando a pessoa fizer o primeiro gesto.
      firstView = false;
      landing = readLanding();
    }
    if (knownHuman()) {
      send(page.path);
      return;
    }
    pending.push(page.path);
    waitForGesture();
  }, [pathname]);

  return null;
}
