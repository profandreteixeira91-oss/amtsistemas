// Editor do fluxo: arrasta os blocos da paleta para a tela, liga as saídas puxando a seta, edita no painel.
// No celular, tocar num bloco da paleta coloca ele no meio da tela. O rascunho salva sozinho; o robô só usa o
// fluxo depois de "Publicar" (o servidor confere tudo antes).
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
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
  CheckCircle2,
  ChevronLeft,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Rocket,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";
import { Button } from "./ui/button.tsx";
import {
  conferirRascunho,
  NOMES_BLOCOS,
  type Bloco,
  type Fluxo,
  type TipoBloco,
} from "../fluxo.ts";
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
} from "../grafo.ts";
import type { ConfigPix } from "../pix.ts";
import type { GradeHorario } from "../horario.ts";
import { cn } from "./ui/utils.ts";
import { GRUPOS_PALETA, VISUAL_BLOCOS } from "./blocos-visual.ts";
import { NoBloco, type DadosNo, type NoFluxo } from "./NoBloco.tsx";
import { PainelBloco } from "./PainelBloco.tsx";
import { DialogoPix } from "./Pix.tsx";
import { Simulador } from "./Simulador.tsx";
import { ProvedorAdaptador, useAdaptador, type AdaptadorEditor } from "./adaptador.tsx";

const TIPO_ARRASTO = "application/x-atd-bloco";
const nodeTypes = { bloco: NoBloco };

/** Posição automática para blocos antigos sem posição (coluna simples). */
function posicaoDe(b: Bloco, i: number) {
  return b.posicao ?? { x: 40 + (i % 3) * 300, y: Math.floor(i / 3) * 220 };
}

/** O que o sistema entrega ao editor ao abrir um fluxo. */
export type DadosEditor = {
  id: string;
  nome: string;
  ativo: boolean;
  publicadoEm: string | null;
  rascunho: Fluxo;
  /** Outros fluxos da empresa, com a versão publicada (o simulador usa no "Ir para outro fluxo"). */
  outros: { id: string; nome: string; ativo: boolean; publicado: Fluxo | null }[];
  pix: ConfigPix | null;
  empresaId: string;
  nomeEmpresa: string;
  horario: GradeHorario | null;
  fuso: string;
  /** false = só leitura. */
  admin: boolean;
};

/** Editor do fluxo. Precisa estar dentro de um ReactFlowProvider (de @xyflow/react). */
export function EditorFluxo({
  inicial,
  adaptador,
  className,
}: {
  inicial: DadosEditor;
  adaptador: AdaptadorEditor;
  /** Classes da caixa do editor (padrão: tela inteira, `h-dvh`). Ex.: `h-[calc(100dvh-4rem)]` abaixo de uma barra. */
  className?: string;
}) {
  return (
    <ProvedorAdaptador valor={adaptador}>
      <EditorInterno inicial={inicial} className={className} />
    </ProvedorAdaptador>
  );
}

function EditorInterno({ inicial, className }: { inicial: DadosEditor; className?: string }) {
  const {
    salvarRascunho,
    publicar: publicarFluxo,
    avisar,
    Link,
    rotas,
    acoesTopo,
    escuro = false,
    consultas,
    ocultarBlocos,
  } = useAdaptador();
  const paleta = useMemo(
    () =>
      PALETA.filter(
        (t) => !ocultarBlocos?.includes(t) && (t !== "consulta" || !!consultas?.fontes.length),
      ),
    [ocultarBlocos, consultas],
  );
  const fontes = useMemo(() => consultas?.fontes.map((f) => f.fonte), [consultas]);
  const { screenToFlowPosition, fitView, setCenter } = useReactFlow();
  // No celular o desenho inteiro fica pequeno demais: começa no Início, num zoom que dá para ler.
  const [estreito] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches,
  );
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
    () => conferirRascunho(fluxo, outrosIds, { pixConfigurado: !!pix, fontes }),
    [fluxo, outrosIds, pix, fontes],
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
        await salvarRascunho({ id: inicial.id, nome: nome.trim() || "Sem nome", rascunho: fluxo });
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

  // Tamanho de cada bloco medido pelo React Flow. Sem `measured` no nó, ele esconde o bloco e as setas até medir
  // de novo, e o desenho pisca a cada mudança.
  const [medidas, setMedidas] = useState<Record<string, { width: number; height: number }>>({});
  // Enquanto o dono arrasta, a posição fica só aqui; o fluxo (e o salvar sozinho) muda uma vez, ao soltar.
  const [arrasto, setArrasto] = useState<Record<string, { x: number; y: number }>>({});
  const arrastoAtual = useRef(arrasto);
  arrastoAtual.current = arrasto;
  // Reaproveita o `data` de cada bloco que não mudou, para o React não redesenhar todos a cada mudança.
  const dadosAnteriores = useRef(new Map<string, DadosNo>());

  const nodes: NoFluxo[] = useMemo(() => {
    const dados = new Map<string, DadosNo>();
    const lista = fluxo.blocos.map((b, i): NoFluxo => {
      const erro = comProblema.get(b.id) === "erro";
      const aviso = comProblema.get(b.id) === "aviso";
      const sim = simulando && b.id === blocoSimulado;
      const antes = dadosAnteriores.current.get(b.id);
      const data =
        antes &&
        antes.bloco === b &&
        antes.erro === erro &&
        antes.aviso === aviso &&
        antes.simulando === sim
          ? antes
          : { bloco: b, erro, aviso, simulando: sim };
      dados.set(b.id, data);
      const solto = arrasto[b.id];
      return {
        id: b.id,
        type: "bloco",
        position: solto ?? posicaoDe(b, i),
        measured: medidas[b.id],
        dragging: !!solto,
        selected: b.id === selecionado,
        deletable: b.tipo !== "inicio" && !somenteLeitura,
        data,
      };
    });
    dadosAnteriores.current = dados;
    return lista;
  }, [
    fluxo.blocos,
    selecionado,
    comProblema,
    somenteLeitura,
    simulando,
    blocoSimulado,
    medidas,
    arrasto,
  ]);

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
            pathOptions: { borderRadius: 14 },
            // As setas que entram e saem do bloco escolhido ficam em destaque.
            animated: b.id === selecionado,
            zIndex: b.id === selecionado || s.destino === selecionado ? 1 : 0,
            style:
              b.id === selecionado || s.destino === selecionado
                ? { stroke: "var(--primary)", strokeWidth: 2 }
                : undefined,
            deletable: !somenteLeitura,
          })),
      ),
    [fluxo.blocos, somenteLeitura, selecionado],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<NoFluxo>[]) => {
      // Medidas valem também no modo só leitura: sem elas o React Flow não mostra os blocos.
      const novasMedidas = changes.filter(
        (c): c is Extract<NodeChange<NoFluxo>, { type: "dimensions" }> =>
          c.type === "dimensions" && !!c.dimensions,
      );
      if (novasMedidas.length) {
        setMedidas((m) => {
          let mudou = false;
          const nova = { ...m };
          for (const c of novasMedidas) {
            const { width, height } = c.dimensions!;
            if (m[c.id]?.width === width && m[c.id]?.height === height) continue;
            nova[c.id] = { width, height };
            mudou = true;
          }
          return mudou ? nova : m;
        });
      }
      if (somenteLeitura) return;

      const arrastando: Record<string, { x: number; y: number }> = {};
      const soltos: { id: string; posicao: { x: number; y: number } }[] = [];
      const remover: string[] = [];
      for (const c of changes) {
        if (c.type === "position") {
          if (c.dragging && c.position) arrastando[c.id] = c.position;
          else if (!c.dragging) {
            const posicao = c.position ?? arrastoAtual.current[c.id];
            if (posicao) soltos.push({ id: c.id, posicao });
          }
        }
        if (c.type === "remove") remover.push(c.id);
      }
      if (soltos.length || remover.length) {
        setFluxo((f) => {
          let novo = f;
          for (const s of soltos) novo = moverBloco(novo, s.id, s.posicao);
          return remover.length ? removerBlocos(novo, remover) : novo;
        });
      }
      const sair = [...soltos.map((s) => s.id), ...remover];
      if (Object.keys(arrastando).length || sair.length) {
        setArrasto((a) => {
          const novo = { ...a, ...arrastando };
          for (const id of sair) delete novo[id];
          return novo;
        });
      }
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
    if (!tipo || !paleta.includes(tipo)) return;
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
      avisar.erro("Antes de publicar, resolva o que está marcado em vermelho.");
      return;
    }
    setPublicando(true);
    try {
      await salvarRascunho({ id: inicial.id, nome: nome.trim() || "Sem nome", rascunho: fluxo });
      const r = await publicarFluxo({ id: inicial.id });
      if (!r.ok) {
        setVerProblemas(true);
        avisar.erro("O fluxo tem pendências. Confira a lista.");
        return;
      }
      setEstadoSalvo("salvo");
      setPublicadoEm(new Date().toISOString());
      avisar.sucesso("Publicado! O robô já responde com este fluxo.");
    } catch (e) {
      avisar.erro(e instanceof Error ? e.message : "Não consegui publicar agora.");
    } finally {
      setPublicando(false);
    }
  }

  const bloco = fluxo.blocos.find((b) => b.id === selecionado) ?? null;
  const vazio = fluxo.blocos.length <= 1;

  return (
    <div className={cn("flex h-dvh flex-col bg-background", className)}>
      {/* barra de cima */}
      <header className="relative z-20 border-b border-border bg-card/70 backdrop-blur-xl">
        <div className="flex items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-3">
          <Button
            asChild
            size="icon"
            variant="ghost"
            className="shrink-0 rounded-xl"
            aria-label="Voltar para os fluxos"
          >
            <Link to={rotas.fluxos}>
              <ChevronLeft className="h-5 w-5" />
            </Link>
          </Button>
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/30 sm:flex">
            <Workflow className="h-[18px] w-[18px] text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value.slice(0, 80))}
              disabled={somenteLeitura}
              placeholder="Nome do fluxo"
              aria-label="Nome do fluxo"
              className="w-full max-w-72 truncate rounded-lg bg-transparent px-1.5 py-0.5 text-[15px] font-semibold tracking-tight outline-none transition-colors placeholder:text-muted-foreground hover:bg-foreground/5 focus:bg-foreground/5 focus:ring-1 focus:ring-primary/50 disabled:hover:bg-transparent"
            />
            <div className="flex min-w-0 items-center gap-2 px-1.5 text-[11px] text-muted-foreground">
              <EstadoSalvo estado={estadoSalvo} />
              <span aria-hidden className="h-1 w-1 shrink-0 rounded-full bg-foreground/20" />
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <span
                  aria-hidden
                  className={cn(
                    "h-1.5 w-1.5 shrink-0 rounded-full",
                    publicadoEm ? "bg-emerald-400" : "bg-amber-400",
                  )}
                />
                <span className="truncate">
                  {publicadoEm ? (
                    <>
                      <span className="hidden sm:inline">Publicado em </span>
                      {new Date(publicadoEm).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </>
                  ) : (
                    <>
                      Não publicado
                      <span className="hidden md:inline">: o robô ainda não usa este fluxo</span>
                    </>
                  )}
                </span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {acoesTopo}
            {!somenteLeitura ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 rounded-xl px-2.5"
                onClick={() => {
                  setFluxo((f) => organizar(f));
                  setTimeout(() => fitView({ padding: 0.2, maxZoom: 1, duration: 300 }), 50);
                }}
                title="Arruma os blocos em camadas a partir do Início"
                aria-label="Organizar"
              >
                <LayoutGrid className="h-4 w-4 lg:mr-1.5" />
                <span className="hidden lg:inline">Organizar</span>
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-9 rounded-xl border-border bg-foreground/[0.03] px-2.5",
                simulando &&
                  "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
              )}
              onClick={() => {
                setSimulando((v) => !v);
                setSelecionado(null);
              }}
              title="Converse com o robô usando este rascunho"
              aria-label="Testar"
              aria-pressed={simulando}
            >
              <MessageCircle className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Testar</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setVerProblemas((v) => !v)}
              className={cn(
                "relative h-9 rounded-xl border-border bg-foreground/[0.03] px-2.5",
                erros.length && "border-destructive/50 text-destructive",
              )}
              aria-label={erros.length ? `${erros.length} pendências` : "Conferir"}
              aria-pressed={verProblemas}
            >
              <AlertTriangle className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">
                {erros.length
                  ? `${erros.length} pendência${erros.length > 1 ? "s" : ""}`
                  : "Conferir"}
              </span>
              {erros.length ? (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white sm:hidden">
                  {erros.length}
                </span>
              ) : null}
            </Button>
            {!somenteLeitura ? (
              <Button
                size="sm"
                onClick={publicarAgora}
                disabled={publicando}
                aria-label="Publicar"
                className="h-9 rounded-xl bg-[image:var(--gradient-primary)] px-3 font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition hover:brightness-110"
              >
                {publicando ? (
                  <Loader2 className="h-4 w-4 animate-spin sm:mr-1.5" />
                ) : (
                  <Rocket className="h-4 w-4 sm:mr-1.5" />
                )}
                <span className="hidden sm:inline">Publicar</span>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* paleta: coluna no computador, faixa de baixo no celular */}
        {!somenteLeitura ? (
          <aside className="relative order-2 shrink-0 border-t border-border bg-card/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:order-1 lg:w-64 lg:border-r lg:border-t-0 lg:bg-card/40 lg:pb-0">
            <div className="hidden px-4 pb-2 pt-4 lg:block">
              <p className="text-sm font-semibold tracking-tight">Blocos</p>
              <p className="text-[11px] text-muted-foreground">
                Arraste para o desenho ou clique para adicionar.
              </p>
            </div>
            <div className="flex gap-2 overflow-x-auto px-2 py-2 [scrollbar-width:none] lg:h-[calc(100%-4.5rem)] lg:flex-col lg:gap-0 lg:overflow-y-auto lg:overflow-x-hidden lg:px-3 lg:pb-4 [&::-webkit-scrollbar]:hidden">
              {GRUPOS_PALETA.filter((g) => g.tipos.some((t) => paleta.includes(t))).map((g) => (
                <div key={g.titulo} className="contents lg:block lg:pt-3">
                  <p className="hidden px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80 lg:block">
                    {g.titulo}
                  </p>
                  <div className="contents lg:flex lg:flex-col lg:gap-1.5">
                    {g.tipos
                      .filter((t) => paleta.includes(t))
                      .map((tipo) => (
                        <ItemPaleta key={tipo} tipo={tipo} onTocar={() => tocarNaPaleta(tipo)} />
                      ))}
                  </div>
                </div>
              ))}
            </div>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-card to-transparent lg:hidden"
            />
          </aside>
        ) : null}

        {/* tela do desenho */}
        <div
          ref={tela}
          className="atd-fluxo relative order-1 min-h-0 flex-1 overflow-hidden lg:order-2"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDrop={soltar}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,oklch(0.78_0.16_75/0.07),transparent_70%)]"
          />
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
            fitView={!estreito}
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
            onInit={() => {
              if (!estreito) return;
              const i = fluxo.blocos.findIndex((b) => b.tipo === "inicio");
              const p = posicaoDe(fluxo.blocos[Math.max(i, 0)], Math.max(i, 0));
              const largura = tela.current?.clientWidth ?? 390;
              const zoom = Math.min(1, Math.max(0.55, (largura - 48) / 300));
              setCenter(p.x + 128, p.y + (tela.current?.clientHeight ?? 600) / 2 / zoom - 40, {
                zoom,
              });
            }}
            minZoom={0.2}
            proOptions={{ hideAttribution: true }}
            colorMode={escuro ? "dark" : "light"}
            connectionLineType={ConnectionLineType.SmoothStep}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1.4}
              color={escuro ? "oklch(1 0 0 / 0.1)" : "oklch(0.4 0.01 260 / 0.22)"}
            />
            <Controls showInteractive={false} className="max-md:!hidden" />
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) => VISUAL_BLOCOS[(n as NoFluxo).data.bloco.tipo].hex}
              nodeStrokeWidth={0}
              nodeBorderRadius={10}
              className="!hidden md:!block"
            />
          </ReactFlow>

          {vazio && !somenteLeitura ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4 lg:bottom-10">
              <div className="flex max-w-sm items-center gap-3 rounded-2xl border border-border bg-card/90 px-4 py-3 shadow-[var(--shadow-elegant)] backdrop-blur-xl">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/30">
                  <Sparkles className="h-4 w-4 text-primary" />
                </span>
                <p className="text-xs text-muted-foreground">
                  <span className="block text-sm font-medium text-foreground">
                    Monte o atendimento
                  </span>
                  <span className="hidden lg:inline">Arraste um bloco da coluna ao lado</span>
                  <span className="lg:hidden">Toque num bloco da faixa de baixo</span> e ligue as
                  bolinhas para criar os caminhos.
                </p>
              </div>
            </div>
          ) : null}

          {verProblemas ? (
            <div className="absolute left-3 top-3 z-10 flex max-h-[60%] w-80 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card/90 shadow-[var(--shadow-elegant)] backdrop-blur-xl">
              <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                {problemas.length ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                )}
                <p className="flex-1 text-sm font-semibold">
                  {problemas.length ? "Conferência do fluxo" : "Tudo certo para publicar"}
                </p>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 rounded-lg"
                  onClick={() => setVerProblemas(false)}
                  aria-label="Fechar a conferência"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {problemas.length ? (
                <ul className="space-y-1 overflow-y-auto p-2 text-xs">
                  {problemas.map((p, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-foreground/5"
                        onClick={() => p.bloco && setSelecionado(p.bloco)}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                            p.nivel === "erro" ? "bg-destructive" : "bg-amber-400",
                          )}
                        />
                        <span
                          className={
                            p.nivel === "erro"
                              ? "text-red-600 dark:text-red-300"
                              : "text-amber-800 dark:text-amber-200"
                          }
                        >
                          {p.mensagem}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  Nenhuma pendência. Publique quando quiser que o robô use este fluxo.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* simulador: lateral no computador, tela cheia no celular */}
        {simulando ? (
          <aside
            className={cn(
              "fixed inset-0 z-30 bg-background lg:static lg:order-3 lg:w-96 lg:border-l lg:border-border lg:bg-card/40",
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
          <aside className="fixed inset-x-0 bottom-0 z-20 flex max-h-[72dvh] flex-col rounded-t-3xl border-t border-border bg-card shadow-[0_-20px_60px_-24px_oklch(0_0_0/0.45)] lg:static lg:order-3 lg:max-h-none lg:w-96 lg:rounded-none lg:border-l lg:border-t-0 lg:border-border lg:bg-card/40 lg:shadow-none">
            <span
              aria-hidden
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-foreground/15 lg:hidden"
            />
            <div className="min-h-0 flex-1 pb-[env(safe-area-inset-bottom)] lg:pb-0">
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
            </div>
          </aside>
        ) : null}
      </div>

      <DialogoPix aberto={dialogoPix} onAberto={setDialogoPix} atual={pix} onSalvo={setPix} />
    </div>
  );
}

function EstadoSalvo({ estado }: { estado: "salvo" | "pendente" | "salvando" | "erro" }) {
  if (estado === "erro")
    return (
      <span className="flex shrink-0 items-center gap-1 text-red-600 dark:text-red-300">
        <AlertTriangle className="h-3 w-3" />
        <span>
          Não salvou<span className="hidden sm:inline">. Confira a internet</span>
        </span>
      </span>
    );
  if (estado === "salvando" || estado === "pendente")
    return (
      <span className="flex shrink-0 items-center gap-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        Salvando…
      </span>
    );
  return (
    <span className="flex shrink-0 items-center gap-1 text-emerald-700 dark:text-emerald-300">
      <Check className="h-3 w-3" />
      Salvo
    </span>
  );
}

/** Um tipo de bloco na paleta: arrasta para o desenho ou toca para pôr no meio da tela. */
function ItemPaleta({ tipo, onTocar }: { tipo: TipoBloco; onTocar: () => void }) {
  const v = VISUAL_BLOCOS[tipo];
  const Icone = v.icone;
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO_ARRASTO, tipo);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onTocar}
      title={v.ajuda}
      className="group flex shrink-0 cursor-grab items-center gap-2.5 rounded-xl border border-border bg-foreground/[0.03] px-2.5 py-2 text-left transition-all hover:-translate-y-px hover:border-foreground/20 hover:bg-foreground/[0.05] hover:shadow-[var(--shadow-elegant)] active:cursor-grabbing active:scale-[0.98] lg:w-full"
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ring-foreground/10",
          v.cor,
        )}
      >
        <Icone className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block whitespace-nowrap text-sm font-medium lg:truncate">
          {NOMES_BLOCOS[tipo]}
        </span>
        <span className="hidden truncate text-[11px] text-muted-foreground lg:block">
          {v.ajuda}
        </span>
      </span>
    </button>
  );
}
