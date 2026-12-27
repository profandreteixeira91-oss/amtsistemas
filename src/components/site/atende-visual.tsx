import {
  Bot,
  CalendarDays,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  QrCode,
  UserRound,
} from "lucide-react";

import { cn } from "@/lib/utils";

// Ilustração do AMT Atende (fluxograma + conversa), desenhada em HTML: não é print do sistema. Usada na página
// /amt-atende e no card do carrossel de sistemas da home. Texto de exemplo, sem nome de empresa real.

type No = { icone: React.ComponentType<{ className?: string }>; tipo: string; texto: string };

const OPCOES: No[] = [
  { icone: CalendarDays, tipo: "Pergunta", texto: "Quais datas?" },
  { icone: ImageIcon, tipo: "Imagem", texto: "Fotos e valores" },
  { icone: QrCode, tipo: "PIX", texto: "Sinal da reserva" },
  { icone: UserRound, tipo: "Equipe", texto: "Passa para a equipe" },
];

function Bloco({
  no,
  destaque = false,
  className,
}: {
  no: No;
  destaque?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-white px-3 py-2 text-left shadow-[var(--shadow-card)]",
        destaque ? "border-[var(--brand-teal)]" : "border-[var(--border)]",
        className,
      )}
    >
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-teal)]">
        <no.icone className="h-3 w-3" />
        {no.tipo}
      </p>
      <p className="mt-0.5 text-[13px] font-medium leading-snug text-[var(--brand-navy)]">
        {no.texto}
      </p>
    </div>
  );
}

/** O fluxograma: início, menu e as quatro saídas. */
export function AtendeFluxo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-[var(--border)] bg-[var(--section-alt)] p-4 sm:p-5",
        className,
      )}
      style={{
        backgroundImage: "radial-gradient(oklch(0.31 0.09 259 / 0.10) 1px, transparent 1px)",
        backgroundSize: "16px 16px",
      }}
    >
      <div className="mx-auto flex max-w-[15rem] flex-col items-center">
        <Bloco
          no={{ icone: MessageSquare, tipo: "Início", texto: "Cliente escreveu" }}
          className="w-full"
        />
        <span aria-hidden className="h-4 w-px bg-[var(--brand-teal)]" />
        <div className="w-full rounded-xl border border-[var(--brand-teal)] bg-white px-3 py-2 shadow-[var(--shadow-card)]">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-teal)]">
            <Bot className="h-3 w-3" />
            Menu
          </p>
          <ol className="mt-1 space-y-0.5 text-[12px] leading-snug text-[var(--brand-navy)]">
            <li>1. Reservas</li>
            <li>2. Fotos e valores</li>
            <li>3. Pagar o sinal</li>
            <li>4. Falar com a equipe</li>
          </ol>
        </div>
      </div>
      <div aria-hidden className="relative mx-auto hidden h-4 w-[75%] sm:block">
        <span className="absolute left-1/2 top-0 h-2 w-px bg-[var(--brand-teal)]" />
        <span className="absolute inset-x-0 top-2 h-px bg-[var(--brand-teal)]" />
        {[0, 33.33, 66.66, 100].map((x) => (
          <span
            key={x}
            className="absolute top-2 h-2 w-px bg-[var(--brand-teal)]"
            style={{ left: `${x}%` }}
          />
        ))}
      </div>
      <span aria-hidden className="mx-auto block h-3 w-px bg-[var(--brand-teal)] sm:hidden" />
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
        {OPCOES.map((o, i) => (
          <Bloco
            key={o.tipo}
            no={o}
            destaque={i === 0}
            className="px-2 py-1.5 [&_p:last-child]:text-[11px]"
          />
        ))}
      </div>
    </div>
  );
}

const CONVERSA: Array<{ de: "cliente" | "robo"; texto: string }> = [
  { de: "cliente", texto: "Oi! Tem quarto para o fim de semana?" },
  {
    de: "robo",
    texto:
      "Olá! Que bom falar com você. Escolha uma opção:\n1. Reservas\n2. Fotos e valores\n3. Pagar o sinal\n4. Falar com a equipe",
  },
  { de: "cliente", texto: "1" },
  { de: "robo", texto: "Para quais datas? Ex.: 10/01 a 12/01" },
];

/** O celular com a conversa que o fluxo gera. */
export function AtendeConversa({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "w-full max-w-[17rem] overflow-hidden rounded-[2rem] border-[6px] border-[var(--brand-navy)] bg-[oklch(0.96_0.012_160)] shadow-xl",
        className,
      )}
    >
      <div className="flex items-center gap-2 bg-[oklch(0.42_0.08_165)] px-3 py-2.5 text-white">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
          <Bot className="h-4 w-4" />
        </span>
        <div className="leading-tight">
          <p className="text-[13px] font-semibold">Sua pousada</p>
          <p className="text-[10px] text-white/75">responde na hora</p>
        </div>
      </div>
      <div className="space-y-1.5 px-2.5 py-3">
        {CONVERSA.map((m, i) => (
          <p
            key={i}
            className={cn(
              "max-w-[85%] whitespace-pre-line rounded-lg px-2.5 py-1.5 text-[12px] leading-snug shadow-sm",
              m.de === "cliente"
                ? "ml-auto rounded-tr-none bg-[oklch(0.9_0.07_150)] text-[oklch(0.25_0.03_160)]"
                : "rounded-tl-none bg-white text-[oklch(0.25_0.03_160)]",
            )}
          >
            {m.texto}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Ilustração completa: fluxograma e conversa lado a lado (empilhados no celular). */
export function AtendeIlustracao({ className }: { className?: string }) {
  return (
    <figure className={cn("grid items-center gap-6 sm:grid-cols-[1.15fr_0.85fr]", className)}>
      <AtendeFluxo />
      <AtendeConversa className="mx-auto" />
      <figcaption className="sr-only">
        Ilustração: o fluxograma de uma pousada (menu com reservas, fotos e valores, sinal por PIX e
        equipe) e a conversa que ele gera no WhatsApp.
      </figcaption>
    </figure>
  );
}

/** Versão do card do carrossel (proporção 16:10): menu e conversa, em tamanho de miniatura. */
export function AtendeCardVisual() {
  return (
    <div
      className="flex h-full w-full items-center gap-3 bg-[var(--section-alt)] px-4 py-3"
      style={{
        backgroundImage: "radial-gradient(oklch(0.31 0.09 259 / 0.10) 1px, transparent 1px)",
        backgroundSize: "14px 14px",
      }}
    >
      <div className="flex w-[52%] flex-col items-center">
        <div className="w-full rounded-lg border border-[var(--border)] bg-white px-2 py-1 shadow-sm">
          <p className="flex items-center gap-1 text-[8px] font-semibold uppercase tracking-[0.1em] text-[var(--brand-teal)]">
            <MessageSquare className="h-2.5 w-2.5" /> Início
          </p>
          <p className="text-[10px] font-medium text-[var(--brand-navy)]">Cliente escreveu</p>
        </div>
        <span aria-hidden className="h-2.5 w-px bg-[var(--brand-teal)]" />
        <div className="w-full rounded-lg border border-[var(--brand-teal)] bg-white px-2 py-1 shadow-sm">
          <p className="flex items-center gap-1 text-[8px] font-semibold uppercase tracking-[0.1em] text-[var(--brand-teal)]">
            <Bot className="h-2.5 w-2.5" /> Menu
          </p>
          <ol className="text-[9.5px] leading-[1.35] text-[var(--brand-navy)]">
            <li>1. Reservas</li>
            <li>2. Fotos e valores</li>
            <li>3. Pagar o sinal</li>
            <li>4. Falar com a equipe</li>
          </ol>
        </div>
        <span aria-hidden className="h-2.5 w-px bg-[var(--brand-teal)]" />
        <div className="flex w-full gap-1">
          {[QrCode, ImageIcon, UserRound].map((Icone, i) => (
            <span
              key={i}
              className="flex h-5 flex-1 items-center justify-center rounded-md border border-[var(--border)] bg-white text-[var(--brand-teal)]"
            >
              <Icone className="h-3 w-3" />
            </span>
          ))}
        </div>
      </div>
      <div className="w-[48%] overflow-hidden rounded-xl border-[3px] border-[var(--brand-navy)] bg-[oklch(0.96_0.012_160)] shadow-md">
        <div className="flex items-center gap-1 bg-[oklch(0.42_0.08_165)] px-2 py-1 text-white">
          <Bot className="h-3 w-3" />
          <p className="text-[9px] font-semibold">Sua pousada</p>
        </div>
        <div className="space-y-1 p-1.5 text-[8.5px] leading-snug text-[oklch(0.25_0.03_160)]">
          <p className="ml-auto max-w-[88%] rounded-md rounded-tr-none bg-[oklch(0.9_0.07_150)] px-1.5 py-1">
            Tem quarto para o fim de semana?
          </p>
          <p className="max-w-[88%] rounded-md rounded-tl-none bg-white px-1.5 py-1">
            Olá! Escolha uma opção: 1. Reservas, 2. Fotos e valores…
          </p>
          <p className="ml-auto w-fit rounded-md rounded-tr-none bg-[oklch(0.9_0.07_150)] px-1.5 py-1">
            1
          </p>
          <p className="max-w-[88%] rounded-md rounded-tl-none bg-white px-1.5 py-1">
            Para quais datas?
          </p>
        </div>
      </div>
    </div>
  );
}
