import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check, CircleDashed } from "lucide-react";
import {
  ATD_NOME,
  AtdProtegido,
  AtdShell,
  AvisoAssinatura,
  NAVEGACAO,
  SeloSituacao,
} from "@/components/atendimento/atd-ui";
import { atdCanais } from "@/lib/atendimento/canais.functions";
import { SEGMENTOS, type ContaAtd } from "@/lib/atendimento/conta.functions";
import { atdListarFluxos } from "@/lib/atendimento/fluxos.functions";
import { atdObterHorario } from "@/lib/atendimento/horario.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/atendimento/")({
  head: () => ({
    meta: [{ title: `Painel | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{(conta) => <Inicio conta={conta} />}</AtdProtegido>,
});

/** O que cada módulo faz, no cartão do Início (a ordem e o ícone vêm de NAVEGACAO). */
const TEXTO_MODULO: Record<string, string> = {
  "/atendimento/fluxos":
    "Monte as respostas do robô arrastando blocos: texto, imagem, vídeo, menu, perguntas e PIX.",
  "/atendimento/conversas": "Veja as conversas e assuma quando o cliente pedir uma pessoa.",
  "/atendimento/canais": "Conecte o WhatsApp da empresa pelo QR Code.",
  "/atendimento/horario": "Diga quando a equipe atende; fora disso o robô avisa.",
  "/atendimento/assinatura": "Plano, faturas e pagamento da mensalidade.",
};

function saudacao(): string {
  const h = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(new Date()),
  );
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function Inicio({ conta }: { conta: ContaAtd }) {
  const segmento = SEGMENTOS.find((s) => s.valor === conta.segmento)?.rotulo;
  const local = [conta.empresa.cidade, conta.empresa.estado].filter(Boolean).join("/");
  const listarFluxos = useServerFn(atdListarFluxos);
  const canais = useServerFn(atdCanais);
  const horario = useServerFn(atdObterHorario);
  const fluxos = useQuery({ queryKey: ["atd-fluxos"], queryFn: () => listarFluxos() });
  const canal = useQuery({ queryKey: ["atd-canais"], queryFn: () => canais() });
  const grade = useQuery({ queryKey: ["atd-horario"], queryFn: () => horario() });

  const passos = [
    {
      feito: !!fluxos.data?.fluxos.some((f) => f.ativo && f.publicadoEm),
      carregando: fluxos.isLoading,
      titulo: "Publicar um fluxo de atendimento",
      texto: "Comece por um modelo do seu tipo de negócio e ajuste os textos.",
      para: "/atendimento/fluxos" as const,
      acao: "Abrir os fluxos",
    },
    {
      feito: canal.data?.whatsapp?.status === "conectado",
      carregando: canal.isLoading,
      titulo: "Conectar o WhatsApp",
      texto: "Leia o QR Code com o celular da empresa.",
      para: "/atendimento/canais" as const,
      acao: "Conectar",
    },
    {
      feito: Object.values(grade.data?.horario ?? {}).some((d) => !!d && d.length > 0),
      carregando: grade.isLoading,
      titulo: "Cadastrar o horário de atendimento",
      texto: "Fora do horário, o robô avisa quando a equipe volta.",
      para: "/atendimento/horario" as const,
      acao: "Cadastrar",
    },
  ];
  const feitos = passos.filter((p) => p.feito).length;
  const carregando = passos.some((p) => p.carregando);

  return (
    <AtdShell largura="larga">
      <AvisoAssinatura conta={conta} />

      <section className="relative overflow-hidden rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-sm text-muted-foreground">{saudacao()}</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {conta.empresa.nome}
            </h1>
            {segmento || local ? (
              <p className="text-sm text-muted-foreground">
                {[segmento, local].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </div>
          <SeloSituacao conta={conta} className="text-sm" />
        </div>
      </section>

      {!carregando && feitos < passos.length ? (
        <section className="rounded-3xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-semibold tracking-tight">Primeiros passos</h2>
              <p className="text-sm text-muted-foreground">
                {feitos} de {passos.length} concluídos.
              </p>
            </div>
            <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[image:var(--gradient-primary)] transition-[width]"
                style={{ width: `${(feitos / passos.length) * 100}%` }}
              />
            </div>
          </div>
          <ol className="divide-y">
            {passos.map((p, i) => (
              <li key={p.titulo} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                    p.feito
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {p.feito ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium", p.feito && "text-muted-foreground line-through")}>
                    {p.titulo}
                  </p>
                  <p className="text-sm text-muted-foreground">{p.texto}</p>
                </div>
                {p.feito ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Feito
                  </span>
                ) : (
                  <Link
                    to={p.para}
                    className="inline-flex items-center gap-1.5 rounded-xl border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent"
                  >
                    {p.acao}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : carregando ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleDashed className="h-4 w-4 animate-spin" /> Conferindo os primeiros passos…
        </div>
      ) : null}

      <section aria-label="Módulos" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {NAVEGACAO.filter((n) => n.para !== "/atendimento").map((m) => (
          <Link
            key={m.para}
            to={m.para}
            className="group relative flex flex-col rounded-2xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-elegant)]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-inset ring-primary/25">
              <m.icone className="atd-destaque h-5 w-5" />
            </span>
            <h2 className="mt-4 font-semibold tracking-tight">{m.rotulo}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {TEXTO_MODULO[m.para]}
            </p>
            <ArrowRight className="absolute right-5 top-5 h-4 w-4 text-muted-foreground/50 transition-all group-hover:translate-x-0.5 group-hover:text-foreground" />
          </Link>
        ))}
      </section>
    </AtdShell>
  );
}
