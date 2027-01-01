// Ícone, cor e explicação curta de cada tipo de bloco no editor (só aparência; regras ficam em lib/atendimento).
import {
  CircleStop,
  Clock,
  CornerDownRight,
  DatabaseZap,
  GitFork,
  Headset,
  ListOrdered,
  MessageCircleQuestionMark,
  MessageSquareText,
  Play,
  QrCode,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { TipoBloco } from "../fluxo.ts";

export type VisualBloco = {
  icone: LucideIcon;
  /** Classes do ícone (texto e fundo suave). */
  cor: string;
  /** Cor cheia do tipo: faixa do bloco no desenho e minimapa. */
  hex: string;
  ajuda: string;
};

export const VISUAL_BLOCOS: Record<TipoBloco, VisualBloco> = {
  inicio: {
    icone: Play,
    cor: "text-emerald-500 bg-emerald-500/10",
    hex: "#10b981",
    ajuda: "Quando o atendimento começa.",
  },
  mensagem: {
    icone: MessageSquareText,
    cor: "text-sky-500 bg-sky-500/10",
    hex: "#0ea5e9",
    ajuda: "Texto, imagem, vídeo, áudio, PDF ou localização.",
  },
  pix: {
    icone: QrCode,
    cor: "text-teal-500 bg-teal-500/10",
    hex: "#14b8a6",
    ajuda: "Manda o QR Code, o copia e cola e a chave PIX.",
  },
  menu: {
    icone: ListOrdered,
    cor: "text-violet-500 bg-violet-500/10",
    hex: "#8b5cf6",
    ajuda: "Opções numeradas; cada uma segue um caminho.",
  },
  pergunta: {
    icone: MessageCircleQuestionMark,
    cor: "text-amber-500 bg-amber-500/10",
    hex: "#f59e0b",
    ajuda: "Pergunta e guarda a resposta (nome, data, telefone…).",
  },
  condicao: {
    icone: GitFork,
    cor: "text-orange-500 bg-orange-500/10",
    hex: "#f97316",
    ajuda: "Segue um caminho conforme a resposta ou a etiqueta.",
  },
  horario: {
    icone: Clock,
    cor: "text-indigo-500 bg-indigo-500/10",
    hex: "#6366f1",
    ajuda: "Separa dentro e fora do horário de atendimento.",
  },
  transferir: {
    icone: Headset,
    cor: "text-rose-500 bg-rose-500/10",
    hex: "#f43f5e",
    ajuda: "Passa a conversa para uma pessoa da equipe.",
  },
  etiqueta: {
    icone: Tag,
    cor: "text-fuchsia-500 bg-fuchsia-500/10",
    hex: "#d946ef",
    ajuda: "Marca o contato (ex.: reserva, orçamento).",
  },
  ir_para: {
    icone: CornerDownRight,
    cor: "text-slate-500 bg-slate-500/10",
    hex: "#64748b",
    ajuda: "Pula para outro bloco ou outro fluxo.",
  },
  consulta: {
    icone: DatabaseZap,
    cor: "text-cyan-600 bg-cyan-500/10",
    hex: "#0891b2",
    ajuda: "Responde com os dados do sistema (ex.: mensalidade, horários).",
  },
  encerrar: {
    icone: CircleStop,
    cor: "text-zinc-500 bg-zinc-500/10",
    hex: "#71717a",
    ajuda: "Termina o atendimento.",
  },
};

/** Grupos da paleta, na ordem em que aparecem. */
export const GRUPOS_PALETA: { titulo: string; tipos: TipoBloco[] }[] = [
  { titulo: "Conversa", tipos: ["mensagem", "menu", "pergunta", "pix"] },
  { titulo: "Regras", tipos: ["horario", "condicao", "etiqueta", "ir_para"] },
  { titulo: "Sistema", tipos: ["consulta"] },
  { titulo: "Final", tipos: ["transferir", "encerrar"] },
];
