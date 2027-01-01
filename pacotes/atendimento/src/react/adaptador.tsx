// O que o editor precisa do sistema que o usa: salvar, publicar, guardar o PIX, subir arquivo, avisar e navegar.
// Cada sistema (AMT Assist, AMT Dojo Manager) monta o seu adaptador; o editor não conhece servidor nem banco.
import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import type { Fluxo } from "../fluxo.ts";
import type { ConfigPix } from "../pix.ts";
import type { TipoMidia } from "../midia.ts";

export type AdaptadorEditor = {
  /** Guarda o rascunho (chamado sozinho, um pouco depois de cada mudança). */
  salvarRascunho: (d: { id: string; nome: string; rascunho: Fluxo }) => Promise<unknown>;
  /** Publica o rascunho salvo. `ok: false` = o servidor achou pendências. */
  publicar: (d: { id: string }) => Promise<{ ok: boolean }>;
  /** Guarda (ou apaga, com null) a chave PIX da empresa. */
  salvarPix: (pix: ConfigPix | null) => Promise<{ ok: true } | { ok: false; erro: string }>;
  /** Sobe o arquivo de um bloco de mensagem e devolve o endereço público. */
  enviarMidia: (arquivo: File) => Promise<{ tipo: TipoMidia; url: string; nome: string }>;
  avisar: { sucesso: (mensagem: string) => void; erro: (mensagem: string) => void };
  /** Link do roteador do sistema (ex.: o Link do TanStack Router). */
  Link: ComponentType<{ to: string; children?: ReactNode; className?: string }>;
  /** Endereços: a lista de fluxos (botão voltar) e a tela do horário de atendimento. */
  rotas: { fluxos: string; horario: string };
  /** Botões extras na barra de cima (ex.: trocar tema). */
  acoesTopo?: ReactNode;
  /** Desenho no modo escuro. */
  escuro?: boolean;
};

const Contexto = createContext<AdaptadorEditor | null>(null);

export function ProvedorAdaptador({ valor, children }: { valor: AdaptadorEditor; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAdaptador(): AdaptadorEditor {
  const a = useContext(Contexto);
  if (!a) throw new Error("EditorFluxo precisa do adaptador (prop `adaptador`).");
  return a;
}
