import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  BedDouble,
  ChevronLeft,
  Loader2,
  Paperclip,
  Sailboat,
  Store,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ATD_NOME, AtdProtegido, AtdTopo, Campo } from "@/components/atendimento/atd-ui";
import { enviarMidia } from "@/components/atendimento/editor/midia";
import type { ContaAtd } from "@/lib/atendimento/conta.functions";
import { atdCriarFluxo } from "@/lib/atendimento/fluxos.functions";
import { atdObterHorario } from "@/lib/atendimento/horario.functions";
import {
  NOMES_MODELO,
  SEGMENTOS_MODELO,
  type DadosModelo,
  type SegmentoModelo,
} from "@/lib/atendimento/modelos";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/atendimento/fluxos/novo")({
  head: () => ({
    meta: [
      { title: `Novo fluxo pelo modelo | ${ATD_NOME}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <AtdProtegido>{(conta) => <Assistente conta={conta} />}</AtdProtegido>,
});

const ICONES: Record<SegmentoModelo, LucideIcon> = {
  pousada: BedDouble,
  passeio: Sailboat,
  restaurante: UtensilsCrossed,
  comercio: Store,
};

/** Nome do arquivo e da lista em cada modelo. */
const TEXTOS: Record<SegmentoModelo, { catalogo: string; lista: string; exemploLista: string }> = {
  pousada: {
    catalogo: "Tabela de preços ou fotos das acomodações",
    lista: "Acomodações",
    exemploLista: "Suíte Mar: até 3 pessoas, vista para o mar\nSuíte Jardim: até 2 pessoas",
  },
  passeio: {
    catalogo: "Tabela de passeios e valores",
    lista: "Passeios e valores",
    exemploLista: "Piscinas naturais: R$ 80 por pessoa\nPasseio de jangada: R$ 120 por pessoa",
  },
  restaurante: {
    catalogo: "Cardápio (PDF ou imagem)",
    lista: "Destaques do cardápio",
    exemploLista: "Peixe ao molho de coco\nMoqueca de camarão",
  },
  comercio: {
    catalogo: "Catálogo ou tabela de preços",
    lista: "Produtos e serviços",
    exemploLista: "Manutenção de ar-condicionado\nInstalação de câmeras",
  },
};

function Assistente({ conta }: { conta: ContaAtd }) {
  const navigate = useNavigate();
  const criar = useServerFn(atdCriarFluxo);
  const [segmento, setSegmento] = useState<SegmentoModelo>(conta.segmento ?? "comercio");
  const [nome, setNome] = useState("Atendimento principal");
  const [dados, setDados] = useState<DadosModelo>({ usarPix: true, delivery: false });
  const obterHorario = useServerFn(atdObterHorario);
  const horarioCadastrado = useQuery({ queryKey: ["atd-horario"], queryFn: () => obterHorario() });
  const temHorario = Object.keys(horarioCadastrado.data?.horario ?? {}).length > 0;
  // Com o horário cadastrado, o modelo usa {horario}: a mensagem acompanha quando o horário mudar.
  useEffect(() => {
    if (temHorario) setDados((d) => (d.horario ? d : { ...d, horario: "{horario}" }));
  }, [temHorario]);
  const [enviandoArquivo, setEnviandoArquivo] = useState(false);
  const [criando, setCriando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const textos = TEXTOS[segmento];
  const admin = conta.papel === "admin";

  const campo = <K extends keyof DadosModelo>(k: K, v: DadosModelo[K]) =>
    setDados((d) => ({ ...d, [k]: v }));
  const texto = (
    k:
      | "horario"
      | "endereco"
      | "mapa"
      | "instagram"
      | "lista"
      | "checkin"
      | "checkout"
      | "pontoEncontro"
      | "oQueLevar",
  ) => ({
    value: dados[k] ?? "",
    onChange: (e: { target: { value: string } }) => campo(k, e.target.value || undefined),
  });

  async function anexar(f: File | undefined) {
    if (!f) return;
    setEnviandoArquivo(true);
    try {
      const m = await enviarMidia(conta.empresa.id, f);
      if (m.tipo !== "imagem" && m.tipo !== "documento")
        throw new Error("Use uma imagem (JPG, PNG) ou um PDF.");
      campo("catalogo", { tipo: m.tipo, url: m.url, nome: m.nome });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não consegui enviar o arquivo.");
    } finally {
      setEnviandoArquivo(false);
      if (arquivo.current) arquivo.current.value = "";
    }
  }

  async function montar(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    try {
      const r = await criar({
        data: { nome: nome.trim() || "Atendimento principal", modelo: { segmento, dados } },
      });
      toast.success("Fluxo montado! Confira os textos e publique quando estiver pronto.");
      navigate({ to: "/atendimento/fluxos/$id", params: { id: r.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não consegui montar o fluxo agora.");
      setCriando(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background">
      <AtdTopo />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        <div>
          <Link
            to="/atendimento/fluxos"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="mr-1 h-4 w-4" /> Fluxos
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Começar por um modelo</h1>
          <p className="text-sm text-muted-foreground">
            Escolha o tipo do seu negócio e preencha o que quiser. O fluxo sai pronto e ligado;
            depois você muda qualquer texto, tira ou põe blocos no editor. O que ficar em branco não
            aparece para o cliente.
          </p>
        </div>

        {!admin ? (
          <p className="rounded-xl border p-4 text-sm">
            Só o administrador da empresa pode criar fluxos.
          </p>
        ) : (
          <form className="space-y-6" onSubmit={montar}>
            <section className="grid gap-3 sm:grid-cols-2">
              {SEGMENTOS_MODELO.map((s) => {
                const Icone = ICONES[s];
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSegmento(s)}
                    aria-pressed={segmento === s}
                    className={cn(
                      "rounded-2xl border bg-card p-4 text-left transition-colors",
                      segmento === s
                        ? "border-primary ring-2 ring-primary/30"
                        : "hover:border-primary/40",
                    )}
                  >
                    <Icone className="h-5 w-5 text-primary" />
                    <p className="mt-2 font-medium">{NOMES_MODELO[s].titulo}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{NOMES_MODELO[s].resumo}</p>
                  </button>
                );
              })}
            </section>

            <section className="space-y-4 rounded-2xl border bg-card p-5">
              <Campo rotulo="Nome do fluxo">
                <Input value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} />
              </Campo>
              <Campo
                rotulo="Horário de atendimento"
                dica={
                  dados.horario === "{horario}"
                    ? "{horario} usa o horário cadastrado em Horário de atendimento e acompanha quando ele mudar."
                    : "Do jeito que você fala para o cliente. Ex.: todos os dias, das 8h às 18h."
                }
              >
                <Input maxLength={200} {...texto("horario")} />
              </Campo>
              <Campo rotulo="Endereço">
                <Input maxLength={300} {...texto("endereco")} />
              </Campo>
              <Campo rotulo="Link do mapa" dica="No Google Maps: Compartilhar › Copiar link.">
                <Input maxLength={300} inputMode="url" {...texto("mapa")} />
              </Campo>
              <Campo rotulo="Instagram">
                <Input maxLength={60} placeholder="@suaempresa" {...texto("instagram")} />
              </Campo>
            </section>

            <section className="space-y-4 rounded-2xl border bg-card p-5">
              <div className="space-y-2">
                <span className="text-sm font-medium">{textos.catalogo}</span>
                {dados.catalogo ? (
                  <div className="flex items-center gap-2 rounded-lg border p-2 text-sm">
                    {dados.catalogo.tipo === "imagem" ? (
                      <img
                        src={dados.catalogo.url}
                        alt=""
                        className="h-12 w-12 rounded object-cover"
                      />
                    ) : (
                      <span>📄</span>
                    )}
                    <span className="min-w-0 flex-1 truncate">{dados.catalogo.nome}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => campo("catalogo", undefined)}
                    >
                      Tirar
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={enviandoArquivo}
                    onClick={() => arquivo.current?.click()}
                  >
                    {enviandoArquivo ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Paperclip className="mr-2 h-4 w-4" />
                    )}
                    Anexar imagem ou PDF
                  </Button>
                )}
                <input
                  ref={arquivo}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => anexar(e.target.files?.[0])}
                />
              </div>
              <Campo
                rotulo={textos.lista}
                dica="Opcional. Vai junto na mensagem, uma linha por item."
              >
                <Textarea
                  rows={4}
                  maxLength={1500}
                  placeholder={textos.exemploLista}
                  {...texto("lista")}
                />
              </Campo>

              {segmento === "pousada" ? (
                <div className="grid grid-cols-2 gap-3">
                  <Campo rotulo="Check-in a partir das">
                    <Input maxLength={40} placeholder="14h" {...texto("checkin")} />
                  </Campo>
                  <Campo rotulo="Check-out até as">
                    <Input maxLength={40} placeholder="12h" {...texto("checkout")} />
                  </Campo>
                </div>
              ) : null}
              {segmento === "passeio" ? (
                <>
                  <Campo rotulo="Ponto de encontro">
                    <Input maxLength={300} {...texto("pontoEncontro")} />
                  </Campo>
                  <Campo rotulo="O que levar">
                    <Input
                      maxLength={300}
                      placeholder="protetor solar, toalha e água"
                      {...texto("oQueLevar")}
                    />
                  </Campo>
                </>
              ) : null}
              {segmento === "restaurante" ? (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={!!dados.delivery}
                    onCheckedChange={(v) => campo("delivery", v === true)}
                  />
                  Fazemos entrega (o robô anota o pedido e o endereço)
                </label>
              ) : null}
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={!!dados.usarPix}
                  onCheckedChange={(v) => campo("usarPix", v === true)}
                />
                <span>
                  Oferecer pagamento por PIX (QR Code, copia e cola e chave)
                  <span className="block text-xs text-muted-foreground">
                    A chave PIX é cadastrada no editor, no bloco PIX, antes de publicar.
                  </span>
                </span>
              </label>
            </section>

            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={criando || enviandoArquivo}
            >
              {criando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Montar o fluxo
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
