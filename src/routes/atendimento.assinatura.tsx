import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ExternalLink, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ATD_NOME, AtdProtegido, AtdTopo } from "@/components/atendimento/atd-ui";
import { cn } from "@/lib/utils";
import {
  PLANOS_ATD,
  formatarReais,
  nomeDaForma,
  nomeDoPlano,
  type CicloAtd,
  type PlanoAtd,
  type StatusPagamento,
} from "@/lib/atendimento/cobranca";
import {
  atdAssinar,
  atdCancelarAssinatura,
  atdObterAssinatura,
  atdPagar,
  type AssinaturaTela,
} from "@/lib/atendimento/cobranca.functions";

export const Route = createFileRoute("/atendimento/assinatura")({
  // Volta do checkout do Mercado Pago.
  validateSearch: z.object({ pagamento: z.enum(["ok", "pendente"]).optional() }),
  head: () => ({
    meta: [{ title: `Assinatura | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{() => <Assinatura />}</AtdProtegido>,
});

function data(iso: string) {
  // AAAA-MM-DD (vencimento) ou ISO: sempre a data de Brasília.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00-03:00`) : new Date(iso);
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const ROTULO_STATUS: Record<StatusPagamento, { texto: string; cor: string }> = {
  pago: { texto: "Pago", cor: "text-emerald-700 dark:text-emerald-400" },
  pendente: { texto: "Em aberto", cor: "text-muted-foreground" },
  estornado: { texto: "Estornado", cor: "text-muted-foreground" },
  cancelado: { texto: "Cancelado", cor: "text-muted-foreground line-through" },
};

/** Abre o checkout numa aba já no clique (o navegador barra janela aberta depois de esperar o servidor). */
async function abrirCheckout(
  pedir: () => Promise<{ ok: true; link: string | null } | { ok: false; erro: string }>,
): Promise<boolean> {
  const aba = window.open("about:blank", "_blank");
  try {
    const r = await pedir();
    if (!r.ok) {
      aba?.close();
      toast.error(r.erro);
      return false;
    }
    if (r.link && aba) aba.location.href = r.link;
    else if (r.link) window.location.href = r.link;
    else aba?.close();
    return true;
  } catch (e) {
    aba?.close();
    toast.error(e instanceof Error ? e.message : "Não foi possível abrir o pagamento.");
    return false;
  }
}

function situacaoTitulo(a: AssinaturaTela): string {
  switch (a.acesso.situacao) {
    case "teste":
      return `Teste grátis: ${a.acesso.dias} ${a.acesso.dias === 1 ? "dia" : "dias"}`;
    case "em_dia":
      return a.periodoFim ? `Em dia até ${data(a.periodoFim)}` : "Em dia";
    case "atrasada":
      return "Pagamento atrasado";
    case "encerrando":
      return "Assinatura cancelada";
    default:
      return "Robô parado";
  }
}

function Assinatura() {
  const qc = useQueryClient();
  const obter = useServerFn(atdObterAssinatura);
  const { pagamento } = Route.useSearch();
  const dados = useQuery({
    queryKey: ["atd-assinatura"],
    queryFn: () => obter(),
    staleTime: 30_000,
    // Voltou do checkout: confere de novo por um tempo, até o aviso do Mercado Pago chegar.
    refetchInterval: pagamento ? 10_000 : false,
  });
  const a = dados.data;
  const [trocando, setTrocando] = useState(false);

  return (
    <div className="min-h-dvh bg-background">
      <AtdTopo />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        <div>
          <Link
            to="/atendimento"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="mr-1 h-4 w-4" /> Painel
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Assinatura</h1>
          <p className="text-sm text-muted-foreground">
            Mensalidade sem fidelidade. Você paga por PIX, cartão ou boleto, na página do Mercado
            Pago.
          </p>
        </div>

        {dados.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : dados.error || !a ? (
          <p className="text-sm text-destructive">
            {dados.error instanceof Error ? dados.error.message : "Não foi possível carregar."}
          </p>
        ) : (
          <>
            {pagamento ? (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
                {pagamento === "ok"
                  ? "Pagamento feito. Assim que o Mercado Pago confirmar, ele aparece aqui (no PIX e no cartão, em poucos minutos)."
                  : "Pagamento em processamento. O boleto leva até 3 dias úteis para compensar; o robô continua respondendo na tolerância."}
              </div>
            ) : null}
            <section className="space-y-3 rounded-2xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">
                    {a.assinada ? nomeDoPlano(a.plano, a.ciclo) : "Sem assinatura"}
                    {a.assinada && a.valorCentavos
                      ? ` · ${formatarReais(a.valorCentavos)}/${a.ciclo === "anual" ? "ano" : "mês"}`
                      : ""}
                  </p>
                  <h2 className="text-lg font-semibold">{situacaoTitulo(a)}</h2>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={dados.isFetching}
                  onClick={() => void qc.invalidateQueries({ queryKey: ["atd-assinatura"] })}
                >
                  <RefreshCw className={cn("mr-1.5 h-4 w-4", dados.isFetching && "animate-spin")} />
                  Atualizar
                </Button>
              </div>
              {a.acesso.aviso ? (
                <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p>{a.acesso.aviso}</p>
                </div>
              ) : null}
              {a.assinada && a.valorCentavos ? <ProximaFatura a={a} /> : null}
            </section>

            {!a.assinada || trocando ? (
              <Planos a={a} aoTerminar={() => setTrocando(false)} />
            ) : null}

            {a.pagamentos.length ? (
              <section className="space-y-2">
                <h2 className="font-medium">Pagamentos</h2>
                <div className="divide-y rounded-2xl border bg-card">
                  {a.pagamentos.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
                    >
                      <span className="w-24">{data(p.vencimento)}</span>
                      <span className="w-24 font-medium">{formatarReais(p.valorCentavos)}</span>
                      <span className={cn("flex-1", ROTULO_STATUS[p.status].cor)}>
                        {ROTULO_STATUS[p.status].texto}
                        {p.status === "pago" && nomeDaForma(p.forma)
                          ? ` · ${nomeDaForma(p.forma)}`
                          : ""}
                        {p.status === "pago" && p.pagoEm ? ` em ${data(p.pagoEm)}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {a.assinada && a.admin ? (
              <div className="flex flex-wrap gap-2">
                {!trocando ? (
                  <Button variant="outline" onClick={() => setTrocando(true)}>
                    Trocar de plano ou de mensal/anual
                  </Button>
                ) : null}
                <Cancelar a={a} />
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

function ProximaFatura({ a }: { a: AssinaturaTela }) {
  const qc = useQueryClient();
  const pagar = useServerFn(atdPagar);
  const [abrindo, setAbrindo] = useState(false);

  async function abrir() {
    setAbrindo(true);
    await abrirCheckout(() => pagar());
    setAbrindo(false);
    await qc.invalidateQueries({ queryKey: ["atd-assinatura"] });
  }

  const venceu =
    a.proximoVencimento < new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <p className="text-sm">
        {a.status === "teste" ? "Primeira mensalidade" : "Próxima mensalidade"}:{" "}
        <span className="font-medium">{formatarReais(a.valorCentavos ?? 0)}</span>,{" "}
        {venceu ? "venceu em" : "vence em"} {data(a.proximoVencimento)}.
      </p>
      {a.admin && a.cobrancaPronta ? (
        <Button
          variant={a.hora ? "default" : "outline"}
          disabled={abrindo}
          onClick={() => void abrir()}
        >
          {abrindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {a.hora ? "Pagar" : "Pagar adiantado"} <ExternalLink className="ml-1.5 h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}

function Planos({ a, aoTerminar }: { a: AssinaturaTela; aoTerminar: () => void }) {
  const qc = useQueryClient();
  const assinar = useServerFn(atdAssinar);
  const [ciclo, setCiclo] = useState<CicloAtd>(a.assinada ? a.ciclo : "mensal");
  const [enviando, setEnviando] = useState<PlanoAtd | null>(null);

  async function escolher(plano: PlanoAtd) {
    setEnviando(plano);
    const ok = await abrirCheckout(() => assinar({ data: { plano, ciclo } }));
    if (ok) {
      toast.success(
        a.assinada ? "Plano alterado. Vale a partir da próxima mensalidade." : "Assinatura feita.",
      );
      aoTerminar();
    }
    setEnviando(null);
    await qc.invalidateQueries({ queryKey: ["atd-assinatura"] });
    await qc.invalidateQueries({ queryKey: ["atd-conta"] });
  }

  const noTeste = a.status === "teste" && a.acesso.situacao === "teste";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">Planos</h2>
        <div className="flex rounded-full border p-0.5 text-sm">
          {(["mensal", "anual"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCiclo(c)}
              className={cn(
                "rounded-full px-3 py-1",
                ciclo === c ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {c === "mensal" ? "Mensal" : `Anual (${12 - a.mesesPagosNoAnual} meses grátis)`}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {PLANOS_ATD.map((p) => {
          const preco = a.precos[p.id];
          const valor = ciclo === "anual" ? preco.anual : preco.mensal;
          return (
            <div
              key={p.id}
              className={cn(
                "flex flex-col rounded-2xl border bg-card p-5",
                !p.disponivel && "opacity-70",
              )}
            >
              <h3 className="font-semibold">{p.nome}</h3>
              <p className="text-sm text-muted-foreground">{p.resumo}</p>
              <p className="mt-3">
                <span className="text-2xl font-semibold">{formatarReais(valor)}</span>
                <span className="text-sm text-muted-foreground">
                  /{ciclo === "anual" ? "ano" : "mês"}
                </span>
              </p>
              {ciclo === "anual" ? (
                <p className="text-xs text-muted-foreground">
                  Equivale a {formatarReais(Math.round(valor / 12))}/mês
                </p>
              ) : null}
              <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                {p.recursos.map((r) => (
                  <li key={r} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {r}
                  </li>
                ))}
              </ul>
              {p.disponivel ? (
                a.admin ? (
                  <Button
                    className="mt-4"
                    disabled={
                      !a.cobrancaPronta ||
                      enviando !== null ||
                      (a.assinada && p.id === a.plano && ciclo === a.ciclo)
                    }
                    onClick={() => void escolher(p.id)}
                  >
                    {enviando === p.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {!a.assinada
                      ? `Assinar o ${p.nome}`
                      : p.id === a.plano && ciclo === a.ciclo
                        ? "Plano atual"
                        : `Mudar para ${p.nome} ${ciclo}`}
                  </Button>
                ) : (
                  <p className="mt-4 text-xs text-muted-foreground">
                    Só o administrador da empresa assina.
                  </p>
                )
              ) : (
                <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Em breve
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        {!a.cobrancaPronta
          ? "A cobrança está sendo configurada pela AMT. Enquanto isso, o teste continua valendo."
          : a.assinada
            ? "A troca vale a partir da próxima mensalidade; o que já foi pago continua valendo."
            : noTeste
              ? `Assinando agora, você não perde o teste: a primeira mensalidade vence em ${data(a.proximoVencimento)}, no fim do teste, e pode ser paga até lá.`
              : `A primeira mensalidade vence em ${data(a.proximoVencimento)}. O robô volta assim que o pagamento entrar.`}{" "}
        Sem fidelidade: cancele quando quiser, e o robô responde até o fim do período pago.
      </p>
    </section>
  );
}

function Cancelar({ a }: { a: AssinaturaTela }) {
  const qc = useQueryClient();
  const cancelar = useServerFn(atdCancelarAssinatura);
  const [saindo, setSaindo] = useState(false);
  const ate =
    a.periodoFim && Date.parse(a.periodoFim) > Date.parse(a.testeFim) ? a.periodoFim : a.testeFim;
  const ateFuturo = Date.parse(ate) > Date.now();

  async function confirmar() {
    setSaindo(true);
    try {
      const r = await cancelar();
      if (!r.ok) toast.error(r.erro);
      else toast.success("Assinatura cancelada.");
      await qc.invalidateQueries({ queryKey: ["atd-assinatura"] });
      await qc.invalidateQueries({ queryKey: ["atd-conta"] });
    } finally {
      setSaindo(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={saindo}>
          {saindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Cancelar a assinatura
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancelar a assinatura?</AlertDialogTitle>
          <AlertDialogDescription>
            A mensalidade em aberto é cancelada e nada mais é cobrado.{" "}
            {ateFuturo
              ? `O robô continua respondendo até ${data(ate)}.`
              : "O robô para de responder."}{" "}
            Fluxos e conversas ficam guardados para quando quiser voltar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Manter</AlertDialogCancel>
          <AlertDialogAction onClick={() => void confirmar()}>
            Cancelar assinatura
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
