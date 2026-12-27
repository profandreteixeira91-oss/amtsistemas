import { useCallback, useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronLeft,
  Instagram,
  Loader2,
  MessageCircle,
  RefreshCw,
  Smartphone,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { ATD_NOME, AtdProtegido, AtdTopo, Campo } from "@/components/atendimento/atd-ui";
import {
  atdCanais,
  atdConectarWhatsApp,
  atdDesconectarWhatsApp,
  atdStatusWhatsApp,
} from "@/lib/atendimento/canais.functions";
import { formatarTelefone } from "@/lib/atendimento/texto";

export const Route = createFileRoute("/atendimento/canais")({
  head: () => ({
    meta: [{ title: `Canais | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{() => <Canais />}</AtdProtegido>,
});

/** O QR do WhatsApp vence em uns 40 s: a tela pede outro sozinha algumas vezes, depois espera o clique. */
const RENOVAR_QR_MS = 35_000;
const MAX_RENOVACOES = 4;
const CONSULTA_MS = 3_000;

function Canais() {
  const qc = useQueryClient();
  const obter = useServerFn(atdCanais);
  const conectar = useServerFn(atdConectarWhatsApp);
  const consultar = useServerFn(atdStatusWhatsApp);
  const desconectar = useServerFn(atdDesconectarWhatsApp);
  const dados = useQuery({ queryKey: ["atd-canais"], queryFn: () => obter() });

  const [modo, setModo] = useState<"qr" | "codigo">("qr");
  const [numero, setNumero] = useState("");
  const [gerando, setGerando] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [expirou, setExpirou] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const renovacoes = useRef(0);

  const aberto = Boolean(qr || codigo);

  const gerar = useCallback(
    async (automatico = false) => {
      if (!automatico) renovacoes.current = 0;
      setGerando(true);
      setExpirou(false);
      try {
        const r = await conectar({
          data: modo === "codigo" ? { numero } : {},
        });
        if (!r.ok) {
          toast.error(r.erro);
          setQr(null);
          setCodigo(null);
          void qc.invalidateQueries({ queryKey: ["atd-canais"] });
          return;
        }
        setQr(modo === "qr" ? r.qr : null);
        setCodigo(modo === "codigo" ? (r.codigo ?? null) : null);
        if (modo === "codigo" && !r.codigo)
          toast.error("O WhatsApp não mandou o código. Tente pelo QR Code.");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Não foi possível gerar.");
      } finally {
        setGerando(false);
      }
    },
    [conectar, modo, numero, qc],
  );

  // Enquanto o QR/código está na tela: consulta se conectou e renova o QR antes de vencer.
  useEffect(() => {
    if (!aberto) return;
    let parar = false;
    const consulta = setInterval(async () => {
      try {
        const s = await consultar();
        if (parar) return;
        if (s.status === "conectado") {
          setQr(null);
          setCodigo(null);
          toast.success(`WhatsApp conectado${s.numero ? `: ${formatarTelefone(s.numero)}` : ""}.`);
          void qc.invalidateQueries({ queryKey: ["atd-canais"] });
        }
      } catch {
        /* tenta de novo na próxima */
      }
    }, CONSULTA_MS);
    const renova = setTimeout(
      () => {
        if (parar) return;
        if (modo === "qr" && renovacoes.current < MAX_RENOVACOES) {
          renovacoes.current++;
          void gerar(true);
        } else {
          setExpirou(true);
          setQr(null);
          setCodigo(null);
        }
      },
      RENOVAR_QR_MS * (modo === "codigo" ? 4 : 1),
    );
    return () => {
      parar = true;
      clearInterval(consulta);
      clearTimeout(renova);
    };
  }, [aberto, qr, codigo, consultar, gerar, modo, qc]);

  async function sair() {
    setSaindo(true);
    try {
      const r = await desconectar();
      if (!r.ok) toast.error(r.erro);
      else toast.success("WhatsApp desconectado. O robô parou de responder nesse número.");
      void qc.invalidateQueries({ queryKey: ["atd-canais"] });
    } finally {
      setSaindo(false);
    }
  }

  const d = dados.data;
  const wa = d?.whatsapp;
  const conectado = wa?.status === "conectado";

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
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Canais</h1>
          <p className="text-sm text-muted-foreground">
            Por onde os clientes falam com a empresa. O robô responde só quando o cliente escreve.
          </p>
        </div>

        {dados.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : dados.error || !d ? (
          <p className="text-sm text-destructive">
            {dados.error instanceof Error ? dados.error.message : "Não foi possível carregar."}
          </p>
        ) : (
          <>
            <section className="space-y-4 rounded-2xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10">
                    <MessageCircle className="h-5 w-5 text-emerald-600" />
                  </span>
                  <div>
                    <h2 className="font-medium">WhatsApp</h2>
                    <p className="text-sm text-muted-foreground">
                      {conectado
                        ? `Conectado${wa?.numero ? `: ${formatarTelefone(wa.numero)}` : ""}`
                        : wa?.status === "conectando"
                          ? "Esperando a leitura do QR Code"
                          : "Não conectado"}
                    </p>
                  </div>
                </div>
                {conectado ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" /> Robô no ar
                  </span>
                ) : null}
              </div>

              {!d.servidorPronto ? (
                <Aviso>
                  O servidor do WhatsApp ainda está sendo preparado pela AMT. Assim que ficar
                  pronto, a conexão aparece aqui.
                </Aviso>
              ) : null}

              {conectado && d.fluxosAtivos === 0 ? (
                <Aviso>
                  Nenhum fluxo está ligado: o robô não vai responder. Publique e ligue um fluxo em{" "}
                  <Link to="/atendimento/fluxos" className="underline">
                    Fluxo de atendimento
                  </Link>
                  .
                </Aviso>
              ) : null}

              {conectado ? (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    O número continua funcionando no celular. Quando alguém da equipe responde um
                    cliente pelo celular, o robô fica quieto nessa conversa por {d.horasPausa}{" "}
                    {d.horasPausa === 1 ? "hora" : "horas"}; depois, a próxima mensagem do cliente
                    volta ao Início do fluxo. Grupos e status nunca recebem resposta.
                  </p>
                  {d.admin ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" disabled={saindo}>
                          {saindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          Desconectar
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Desconectar o WhatsApp?</AlertDialogTitle>
                          <AlertDialogDescription>
                            O robô para de responder nesse número. As conversas gravadas ficam. Para
                            voltar, é só ler o QR Code de novo.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => void sair()}>
                            Desconectar
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : null}
                </div>
              ) : d.servidorPronto && !d.admin ? (
                <p className="text-sm text-muted-foreground">
                  Só o administrador da empresa conecta o WhatsApp.
                </p>
              ) : d.servidorPronto ? (
                <Tabs
                  value={modo}
                  onValueChange={(v) => {
                    setModo(v as "qr" | "codigo");
                    setQr(null);
                    setCodigo(null);
                    setExpirou(false);
                  }}
                >
                  <TabsList>
                    <TabsTrigger value="qr">QR Code</TabsTrigger>
                    <TabsTrigger value="codigo">Código no celular</TabsTrigger>
                  </TabsList>

                  <TabsContent value="qr" className="space-y-4 pt-2">
                    <Passos ultimo="Toque em Conectar aparelho e aponte a câmera para o QR Code abaixo." />
                    {qr ? (
                      <div className="flex flex-col items-center gap-2">
                        <img
                          src={qr}
                          alt="QR Code para conectar o WhatsApp"
                          className="h-64 w-64 rounded-lg border bg-white p-2"
                        />
                        <p className="text-xs text-muted-foreground">
                          O QR Code muda sozinho a cada poucos segundos. Esta tela avisa quando
                          conectar.
                        </p>
                      </div>
                    ) : (
                      <BotaoGerar
                        gerando={gerando}
                        expirou={expirou}
                        texto="Mostrar o QR Code"
                        onClick={() => void gerar()}
                      />
                    )}
                  </TabsContent>

                  <TabsContent value="codigo" className="space-y-4 pt-2">
                    <p className="text-sm text-muted-foreground">
                      Para quando o WhatsApp está no mesmo celular em que você está vendo esta tela.
                    </p>
                    {codigo ? (
                      <div className="space-y-3">
                        <Passos ultimo="Toque em Conectar aparelho › Conectar com número de telefone e digite o código:" />
                        <p className="text-center font-mono text-3xl font-semibold tracking-[0.3em]">
                          {codigo.length === 8
                            ? `${codigo.slice(0, 4)}-${codigo.slice(4)}`
                            : codigo}
                        </p>
                      </div>
                    ) : (
                      <>
                        <Campo rotulo="Número do WhatsApp da empresa" dica="Com DDD, só números.">
                          <Input
                            inputMode="tel"
                            placeholder="82 99999-9999"
                            value={numero}
                            onChange={(e) => setNumero(e.target.value)}
                          />
                        </Campo>
                        <BotaoGerar
                          gerando={gerando}
                          expirou={expirou}
                          texto="Gerar o código"
                          disabled={numero.replace(/\D/g, "").length < 10}
                          onClick={() => void gerar()}
                        />
                      </>
                    )}
                  </TabsContent>
                </Tabs>
              ) : null}
            </section>

            <section className="flex items-center gap-3 rounded-2xl border bg-card p-5 opacity-80">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-500/10">
                <Instagram className="h-5 w-5 text-pink-600" />
              </span>
              <div>
                <h2 className="font-medium">Instagram</h2>
                <p className="text-sm text-muted-foreground">
                  Direct do Instagram da empresa. Em breve.
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <p>{children}</p>
    </div>
  );
}

function Passos({ ultimo }: { ultimo: string }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      <li>Abra o WhatsApp (de preferência o WhatsApp Business) no celular da empresa.</li>
      <li>
        Toque em <strong>Configurações</strong> (ou nos três pontinhos) ›{" "}
        <strong>Aparelhos conectados</strong>.
      </li>
      <li>{ultimo}</li>
    </ol>
  );
}

function BotaoGerar({
  gerando,
  expirou,
  texto,
  disabled,
  onClick,
}: {
  gerando: boolean;
  expirou: boolean;
  texto: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="space-y-2">
      {expirou ? (
        <p className="text-sm text-muted-foreground">
          O tempo acabou. Gere de novo quando estiver com o celular na mão.
        </p>
      ) : null}
      <Button onClick={onClick} disabled={gerando || disabled}>
        {gerando ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : expirou ? (
          <RefreshCw className="mr-2 h-4 w-4" />
        ) : (
          <Smartphone className="mr-2 h-4 w-4" />
        )}
        {gerando ? "Preparando…" : texto}
      </Button>
      {gerando ? (
        <p className="text-xs text-muted-foreground" role="status">
          Preparando a conexão com o WhatsApp. Na primeira vez leva uns 10 segundos.
        </p>
      ) : null}
    </div>
  );
}
