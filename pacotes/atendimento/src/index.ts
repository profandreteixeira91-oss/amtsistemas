// @amtsistemas/atendimento — motor do atendimento (fluxo de bot), funções puras, sem rede nem banco.
// Cada módulo também sai sozinho: @amtsistemas/atendimento/fluxo, /motor, /grafo, /pix, /horario, /saida,
// /conversa, /texto, /whatsapp, /qr-png e /midia. O editor e o simulador ficam em @amtsistemas/atendimento/react.
export * from "./fluxo.ts";
export * from "./motor.ts";
export * from "./grafo.ts";
export * from "./pix.ts";
export * from "./horario.ts";
export * from "./saida.ts";
export * from "./conversa.ts";
export * from "./texto.ts";
export * from "./whatsapp.ts";
export * from "./qr-png.ts";
export * from "./midia.ts";
