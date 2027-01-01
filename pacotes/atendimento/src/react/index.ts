// Editor de fluxo (arrastar e soltar) e simulador. Importe também o estilo:
//   import "@amtsistemas/atendimento/estilo.css";
// O editor usa classes do Tailwind (v4) com os tokens do shadcn (bg-card, text-muted-foreground, border-border...):
// no CSS do sistema, acrescente  @source "../node_modules/@amtsistemas/atendimento/dist";
export { EditorFluxo, type DadosEditor } from "./EditorFluxo.tsx";
/** O editor precisa estar dentro dele (o mesmo do @xyflow/react, para o sistema não depender direto da biblioteca). */
export { ReactFlowProvider as ProvedorFluxo } from "@xyflow/react";
export { Simulador } from "./Simulador.tsx";
export { PreviaPix, DialogoPix } from "./Pix.tsx";
export { VISUAL_BLOCOS, GRUPOS_PALETA } from "./blocos-visual.ts";
export {
  ProvedorAdaptador,
  useAdaptador,
  type AdaptadorEditor,
  type ConsultasEditor,
  type FonteConsulta,
} from "./adaptador.tsx";
