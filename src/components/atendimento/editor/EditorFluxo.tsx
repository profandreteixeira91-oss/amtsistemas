// Editor do fluxo: arrasta os blocos da paleta para a tela, liga as saídas puxando a seta, edita no painel.
// No celular, tocar num bloco da paleta coloca ele no meio da tela. O rascunho salva sozinho; o robô só usa o
// fluxo depois de "Publicar" (o servidor confere tudo antes).
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  CloudUpload,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Rocket,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  conferirRascunho,
  NOMES_BLOCOS,
  type Bloco,
  type Fluxo,
  type TipoBloco,
} from "@/lib/atendimento/fluxo";
import {
  atdPublicarFluxo,
  atdSalvarRascunho,
  type FluxoEditor,
} from "@/lib/atendimento/fluxos.functions";
import {
  PALETA,
  atualizarBloco,
  ligar,
  moverBloco,
  novoBloco,
  novoId,
  organizar,
  removerBlocos,
  saidas,
} from "@/lib/atendimento/grafo";
import type { ConfigPix } from "@/lib/atendimento/pix";
import { cn } from "@/lib/utils";
import { VISUAL_BLOCOS } from "./blocos-visual";
import { NoBloco, type NoFluxo } from "./NoBloco";
import { PainelBloco } from "./PainelBloco";
import { DialogoPix } from "./Pix";
import { Simulador } from "./Simulador";

const TIPO_ARRASTO = "application/x-atd-bloco";
const nodeTypes = { bloco: NoBloco };

/** Posição automática para blocos antigos sem posição (coluna simples). */
function posicaoDe(b: Bloco, i: number) {
  return b.posicao ?? { x: 40 + (i % 3) * 300, y: Math.floor(i / 3) * 220 };
}

export function EditorFluxo({ inicial }: { inicial: FluxoEditor }) {
  const salvar = useServerFn(atdSalvarRascunho);
  const publicar = useServerFn(atdPublicarFluxo);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const tela = useRef<HTMLDivElement>(null);

  const [fluxo, setFluxo] = useState<Fluxo>(inicial.rascunho);
  const [nome, setNome] = useState(inicial.nome);
  const [pix, setPix] = useState<ConfigPix | null>(inicial.pix);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [estadoSalvo, setEstadoSalvo] = useState<"salvo" | "pendente" | "salvando" | "erro">(
    "salvo",
  );
  const [publicando, setPublicando] = useState(false);
  const [publicadoEm, setPublicadoEm] = useState(inicial.publicadoEm);
  const [verProblemas, setVerProblemas] = useState(false);
  const [dialogoPix, setDialogoPix] = useState(false);
  const [simulando, setSimulando] = useState(false);
  const [blocoSimulado, setBlocoSimulado] = useState<string | null>(null);
  const somenteLeitura = !inicial.admin;

  const outrosIds = useMemo(() => inicial.outros.map((o) => o.id), [inicial.outros]);
  const { problemas, fluxo: fluxoConferido } = useMemo(
    () => conferirRascunho(fluxo, outrosIds, { pixConfigurado: !!pix }),
    [fluxo, outrosIds, pix],
  );
  const erros = problemas.filter((p) => p.nivel === "erro");

  // ---------- salvar sozinho ----------
  const versao = useRef(0);
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    if (somenteLeitura) return;
    const minha = ++versao.current;
    setEstadoSalvo("pendente");
    const t = setTimeout(async () => {
      setEstadoSalvo("salvando");
      try {
        await salvar({
          data: { id: inicial.id, nome: nome.trim() || "Sem nome", rascunho: fluxo },
        });
        if (versao.current === minha) setEstadoSalvo("salvo");
      } catch {
        if (versao.current === minha) setEstadoSalvo("erro");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [fluxo, nome]); // eslint-disable-line react-hooks/exhaustive-deps -- salva quando o conteúdo muda

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => {
      if (estadoSalvo !== "salvo") e.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [estadoSalvo]);

  // ---------- desenho ----------
  const comProblema = useMemo(() => {
    const m = new Map<string, "erro" | "aviso">();
    for (const p of problemas) if (p.bloco && m.get(p.bloco) !== "erro") m.set(p.bloco, p.nivel);
    return m;
  }, [problemas]);

  const nodes: NoFluxo[] = useMemo(
    () =>
      fluxo.blocos.map((b, i) => ({
        id: b.id,
        type: "bloco",
        position: posicaoDe(b, i),
        selected: b.id === selecionado,
        deletable: b.tipo !== "inicio" && !somenteLeitura,
        data: {
          bloco: b,
          erro: comProblema.get(b.id) === "erro",
          aviso: comProblema.get(b.id) === "aviso",
          simulando: simulando && b.id === blocoSimulado,
        },
      })),
    [fluxo.blocos, selecionado, comProblema, somenteLeitura, simulando, blocoSimulado],
  );

  const edges: Edge[] = useMemo(
    () =>
      fluxo.blocos.flatMap((b) =>
        saidas(b)
          .filter((s) => s.destino && fluxo.blocos.some((x) => x.id === s.destino))
          .map((s) => ({
            id: `${b.id}|${s.chave}`,
            source: b.id,
            sourceHandle: s.chave,
            target: s.destino!,
            type: "smoothstep",
            animated: false,
            deletable: !somenteLeitura,
          })),
      ),
    [fluxo.blocos, somenteLeitura],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<NoFluxo>[]) => {
      if (somenteLeitura) return;
      setFluxo((f) => {
        let novo = f;
        const remover: string[] = [];
        for (const c of changes) {
          if (c.type === "position" && c.position) novo = moverBloco(novo, c.id, c.position);
          if (c.type === "remove") remover.push(c.id);
        }
        return remover.length ? removerBlocos(novo, remover) : novo;
      });
      for (const c of changes) {
        if (c.type === "select" && c.selected) setSelecionado(c.id);
        if (c.type === "remove") setSelecionado((s) => (s === c.id ? null : s));
      }
    },
    [somenteLeitura],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      if (somenteLeitura) return;
      const removidas = changes.filter((c) => c.type === "remove");
      if (!removidas.length) return;
      setFluxo((f) =>
        removidas.reduce((acc, c) => {
          const [origem, chave] = c.id.split("|");
          return ligar(acc, origem, chave, undefined);
        }, f),
      );
    },
    [somenteLeitura],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (somenteLeitura || !c.source || !c.target || !c.sourceHandle) return;
      setFluxo((f) => ligar(f, c.source, c.sourceHandle!, c.target));
    },
    [somenteLeitura],
  );

  const fluxoAtual = useRef(fluxo);
  fluxoAtual.current = fluxo;
  const adicionar = useCallback(
    (tipo: TipoBloco, posicao: { x: number; y: number }) => {
      if (somenteLeitura) return;
      const id = novoId(fluxoAtual.current, tipo);
      setFluxo((f) => ({ ...f, blocos: [...f.blocos, novoBloco(tipo, id, posicao)] }));
      setSelecionado(id);
    },
    [somenteLeitura],
  );

  function soltar(e: DragEvent) {
    e.preventDefault();
    const tipo = e.dataTransfer.getData(TIPO_ARRASTO) as TipoBloco;
    if (!tipo || !PALETA.includes(tipo)) return;
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    adicionar(tipo, { x: p.x - 128, y: p.y - 30 });
  }

  function tocarNaPaleta(tipo: TipoBloco) {
    const r = tela.current?.getBoundingClientRect();
    const centro = r ? { x: r.left + r.width / 2, y: r.top + r.height / 3 } : { x: 200, y: 200 };
    const p = screenToFlowPosition(centro);
    adicionar(tipo, { x: p.x - 128 + Math.random() * 40, y: p.y - 30 + Math.random() * 40 });
  }

  async function publicarAgora() {
    if (erros.length) {
      setVerProblemas(true);
      toast.error("Antes de publicar, resolva o que está marcado em vermelho.");
      return;
    }
    setPublicando(true);
    try {
      await salvar({ data: { id: inicial.id, nome: nome.trim() || "Sem nome", rascunho: fluxo } });
      const r = await publicar({ data: { id: inicial.id } });
      if (!r.ok) {
        setVerProblemas(true);
        toast.error("O fluxo tem pendências. Confira a lista.");
        return;
      }
      setEstadoSalvo("salvo");
      setPublicadoEm(new Date().toISOString());
      toast.success("Publicado! O robô já responde com este fluxo.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não consegui publicar agora.");
    } finally {
      setPublicando(false);
    }
  }

  const bloco = fluxo.blocos.find((b) => b.id === selecionado) ?? null;

  return (
    <div className="flex h-dvh flex-col bg-background">
      {/* barra de cima */}
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <Button asChild size="icon" variant="ghost" aria-label="Voltar para os fluxos">
          <Link to="/atendimento/fluxos">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <Input
          value={nome}
          onChange={(e) => setNome(e.target.value.slice(0, 80))}
          disabled={somenteLeitura}
          className="h-9 w-44 sm:w-64"
          aria-label="Nome do fluxo"
        />
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {estadoSalvo === "salvando" || estadoSalvo === "pendente" ? (
            <>
              <CloudUpload className="h-3.5 w-3.5" /> Salvando…
            </>
          ) : estadoSalvo === "erro" ? (
            <span className="text-destructive">Não salvou. Confira a internet.</span>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" /> Rascunho salvo
            </>
          )}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {!somenteLeitura ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFluxo((f) => organizar(f));
                setTimeout(() => fitView({ padding: 0.2, maxZoom: 1, duration: 300 }), 50);
              }}
              title="Arruma os blocos em camadas a partir do Início"
            >
              <LayoutGrid className="mr-1.5 h-4 w-4" />
              Organizar
            </Button>
          ) : null}
          <Button
            variant={simulando ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              setSimulando((v) => !v);
              setSelecionado(null);
            }}
            title="Converse com o robô usando este rascunho"
          >
            <MessageCircle className="mr-1.5 h-4 w-4" />
            Testar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setVerProblemas((v) => !v)}
            className={cn(erros.length && "border-destructive/50 text-destructive")}
          >
            <AlertTriangle className="mr-1.5 h-4 w-4" />
            {erros.length ? `${erros.length} pendência${erros.length > 1 ? "s" : ""}` : "Conferir"}
          </Button>
          {!somenteLeitura ? (
            <Button size="sm" onClick={publicarAgora} disabled={publicando}>
              {publicando ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="mr-1.5 h-4 w-4" />
              )}
              Publicar
            </Button>
          ) : null}
        </div>
        <p className="w-full text-[11px] text-muted-foreground sm:w-auto">
          {publicadoEm
            ? `Publicado em ${new Date(publicadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
            : "Ainda não publicado: o robô não usa este fluxo."}
        </p>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* paleta */}
        {!somenteLeitura ? (
          <aside className="order-2 flex shrink-0 gap-2 overflow-x-auto border-t p-2 lg:order-1 lg:w-52 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-t-0">
            <p className="hidden px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground lg:block">
              Arraste para a tela
            </p>
            {PALETA.map((tipo) => {
              const v = VISUAL_BLOCOS[tipo];
              const Icone = v.icone;
              return (
                <button
                  key={tipo}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TIPO_ARRASTO, tipo);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => tocarNaPaleta(tipo)}
                  title={v.ajuda}
                  className="flex shrink-0 cursor-grab items-center gap-2 rounded-lg border bg-card px-2.5 py-2 text-left text-sm hover:border-primary/50 active:cursor-grabbing"
                >
                  <span
                    className={cn("flex h-7 w-7 items-center justify-center rounded-md", v.cor)}
                  >
                    <Icone className="h-4 w-4" />
                  </span>
                  <span className="whitespace-nowrap">{NOMES_BLOCOS[tipo]}</span>
                </button>
              );
            })}
          </aside>
        ) : null}

        {/* tela do desenho */}
        <div
          ref={tela}
          className="relative order-1 min-h-0 flex-1 lg:order-2"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDrop={soltar}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onPaneClick={() => setSelecionado(null)}
            nodesDraggable={!somenteLeitura}
            nodesConnectable={!somenteLeitura}
            deleteKeyCode={somenteLeitura ? null : ["Backspace", "Delete"]}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
            minZoom={0.2}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={20} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable className="!hidden md:!block" />
          </ReactFlow>

          {verProblemas ? (
            <div className="absolute left-3 top-3 z-10 max-h-[50%] w-80 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border bg-card p-3 shadow-lg">
              <p className="mb-2 text-sm font-medium">
                {problemas.length ? "Conferência do fluxo" : "Tudo certo para publicar ✅"}
              </p>
              <ul className="space-y-1.5 text-xs">
                {problemas.map((p, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      className={cn(
                        "text-left hover:underline",
                        p.nivel === "erro"
                          ? "text-destructive"
                          : "text-amber-700 dark:text-amber-300",
                      )}
                      onClick={() => p.bloco && setSelecionado(p.bloco)}
                    >
                      {p.nivel === "erro" ? "● " : "○ "}
                      {p.mensagem}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {/* simulador: lateral no computador, tela cheia no celular */}
        {simulando ? (
          <aside
            className={cn(
              "fixed inset-0 z-30 bg-background lg:static lg:order-3 lg:w-96 lg:border-l",
              bloco && "hidden",
            )}
          >
            <Simulador
              fluxoId={inicial.id}
              nomeFluxo={nome}
              fluxo={fluxoConferido}
              outros={inicial.outros}
              nomeEmpresa={inicial.nomeEmpresa}
              pix={pix}
              horario={inicial.horario}
              fuso={inicial.fuso}
              onBlocoAtual={setBlocoSimulado}
              onFechar={() => setSimulando(false)}
            />
          </aside>
        ) : null}

        {/* painel do bloco: lateral no computador, gaveta de baixo no celular */}
        {bloco ? (
          <aside className="fixed inset-x-0 bottom-0 z-20 max-h-[70dvh] rounded-t-2xl border-t bg-background shadow-2xl lg:static lg:order-3 lg:max-h-none lg:w-96 lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none">
            <PainelBloco
              key={bloco.id}
              bloco={bloco}
              blocos={fluxo.blocos}
              outrosFluxos={inicial.outros}
              problemas={problemas.filter((p) => p.bloco === bloco.id)}
              empresaId={inicial.empresaId}
              pix={pix}
              onMudar={(b) => !somenteLeitura && setFluxo((f) => atualizarBloco(f, b))}
              onExcluir={() => {
                setFluxo((f) => removerBlocos(f, [bloco.id]));
                setSelecionado(null);
              }}
              onFechar={() => setSelecionado(null)}
              onConfigurarPix={() => setDialogoPix(true)}
            />
          </aside>
        ) : null}
      </div>

      <DialogoPix aberto={dialogoPix} onAberto={setDialogoPix} atual={pix} onSalvo={setPix} />
    </div>
  );
}
