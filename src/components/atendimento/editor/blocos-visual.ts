// Ícone, cor e explicação curta de cada tipo de bloco no editor (só aparência; regras ficam em lib/atendimento).
import {
  CircleStop,
  Clock,
  CornerDownRight,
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
import type { TipoBloco } from "@/lib/atendimento/fluxo";

export const VISUAL_BLOCOS: Record<TipoBloco, { icone: LucideIcon; cor: string; ajuda: string }> = {
  inicio: {
    icone: Play,
    cor: "text-emerald-500 bg-emerald-500/10",
    ajuda: "Quando o atendimento começa.",
  },
  mensagem: {
    icone: MessageSquareText,
    cor: "text-sky-500 bg-sky-500/10",
    ajuda: "Texto, imagem, vídeo, áudio, PDF ou localização.",
  },
  pix: {
    icone: QrCode,
    cor: "text-teal-500 bg-teal-500/10",
    ajuda: "Manda o QR Code, o copia e cola e a chave PIX.",
  },
  menu: {
    icone: ListOrdered,
    cor: "text-violet-500 bg-violet-500/10",
    ajuda: "Opções numeradas; cada uma segue um caminho.",
  },
  pergunta: {
    icone: MessageCircleQuestionMark,
    cor: "text-amber-500 bg-amber-500/10",
    ajuda: "Pergunta e guarda a resposta (nome, data, telefone…).",
  },
  condicao: {
    icone: GitFork,
    cor: "text-orange-500 bg-orange-500/10",
    ajuda: "Segue um caminho conforme a resposta ou a etiqueta.",
  },
  horario: {
    icone: Clock,
    cor: "text-indigo-500 bg-indigo-500/10",
    ajuda: "Separa dentro e fora do horário de atendimento.",
  },
  transferir: {
    icone: Headset,
    cor: "text-rose-500 bg-rose-500/10",
    ajuda: "Passa a conversa para uma pessoa da equipe.",
  },
  etiqueta: {
    icone: Tag,
    cor: "text-fuchsia-500 bg-fuchsia-500/10",
    ajuda: "Marca o contato (ex.: reserva, orçamento).",
  },
  ir_para: {
    icone: CornerDownRight,
    cor: "text-slate-500 bg-slate-500/10",
    ajuda: "Pula para outro bloco ou outro fluxo.",
  },
  encerrar: {
    icone: CircleStop,
    cor: "text-zinc-500 bg-zinc-500/10",
    ajuda: "Termina o atendimento.",
  },
};
