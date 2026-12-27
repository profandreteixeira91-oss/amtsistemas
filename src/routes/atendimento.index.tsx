import { Link, createFileRoute } from "@tanstack/react-router";
import {
  CalendarClock,
  GitBranch,
  Inbox,
  MessageCircle,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { ATD_NOME, AtdProtegido, AtdTopo, AvisoAssinatura } from "@/components/atendimento/atd-ui";
import { SEGMENTOS, type ContaAtd } from "@/lib/atendimento/conta.functions";

export const Route = createFileRoute("/atendimento/")({
  head: () => ({
    meta: [{ title: `Painel | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{(conta) => <Inicio conta={conta} />}</AtdProtegido>,
});

function situacaoTexto(conta: ContaAtd): string {
  const { acesso } = conta;
  if (acesso.situacao === "teste") {
    return acesso.dias === 0
      ? "Teste grátis: acaba hoje"
      : `Teste grátis: ${acesso.dias} ${acesso.dias === 1 ? "dia" : "dias"}`;
  }
  if (acesso.situacao === "em_dia") return "Assinatura em dia";
  if (acesso.situacao === "atrasada") return "Mensalidade atrasada";
  if (acesso.situacao === "encerrando") return "Assinatura cancelada";
  return "Atendimento parado";
}

type Modulo = {
  icone: LucideIcon;
  titulo: string;
  texto: string;
  para?:
    | "/atendimento/fluxos"
    | "/atendimento/horario"
    | "/atendimento/canais"
    | "/atendimento/conversas"
    | "/atendimento/assinatura";
};

// Módulos ainda não feitos ficam como "em breve" para o dono saber o que vem. Não ligar link até existir.
const MODULOS: Modulo[] = [
  {
    icone: GitBranch,
    titulo: "Fluxo de atendimento",
    texto:
      "Monte as respostas do robô arrastando blocos: texto, imagem, vídeo, menu, perguntas e PIX.",
    para: "/atendimento/fluxos",
  },
  {
    icone: MessageCircle,
    titulo: "Canais",
    texto: "Conecte o WhatsApp (QR Code) e o Instagram da empresa.",
    para: "/atendimento/canais",
  },
  {
    icone: Inbox,
    titulo: "Conversas",
    texto: "Veja as conversas e assuma quando o cliente pedir uma pessoa.",
    para: "/atendimento/conversas",
  },
  {
    icone: CalendarClock,
    titulo: "Horário de atendimento",
    texto: "Diga quando a equipe atende; fora disso o robô avisa.",
    para: "/atendimento/horario",
  },
  {
    icone: Settings2,
    titulo: "Assinatura",
    texto: "Plano, faturas e pagamento da mensalidade.",
    para: "/atendimento/assinatura",
  },
];

function Inicio({ conta }: { conta: ContaAtd }) {
  const segmento = SEGMENTOS.find((s) => s.valor === conta.segmento)?.rotulo;
  return (
    <div className="min-h-dvh bg-background">
      <AtdTopo />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <AvisoAssinatura conta={conta} />
        <section className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{conta.empresa.nome}</h1>
            <p className="text-sm text-muted-foreground">
              {[segmento, [conta.empresa.cidade, conta.empresa.estado].filter(Boolean).join("/")]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <span className="rounded-full border px-3 py-1 text-sm">{situacaoTexto(conta)}</span>
        </section>
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULOS.map((m) => {
            const conteudo = (
              <>
                <m.icone className="h-5 w-5 text-primary" />
                <h2 className="mt-3 font-medium">{m.titulo}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{m.texto}</p>
                {m.para ? null : (
                  <span className="mt-3 inline-block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Em breve
                  </span>
                )}
              </>
            );
            return m.para ? (
              <Link
                key={m.titulo}
                to={m.para}
                className="rounded-2xl border bg-card p-5 transition-colors hover:border-primary/50"
              >
                {conteudo}
              </Link>
            ) : (
              <div key={m.titulo} className="rounded-2xl border bg-card p-5 opacity-80">
                {conteudo}
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
