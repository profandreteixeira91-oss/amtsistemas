import { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  ChevronLeft,
  FileText,
  Hand,
  Inbox,
  Loader2,
  MapPin,
  Search,
  Send,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ATD_NOME, AtdProtegido, AtdTopo, Campo } from "@/components/atendimento/atd-ui";
import { cn } from "@/lib/utils";
import { precisaResposta, situacaoDaConversa } from "@/lib/atendimento/conversa";
import {
  atdAssumirConversa,
  atdDevolverAoRobo,
  atdEnviarMensagem,
  atdListarConversas,
  atdMarcarLida,
  atdObterConversa,
  atdSalvarContato,
  type ConversaAberta,
  type ItemConversa,
  type MensagemConversa,
} from "@/lib/atendimento/conversas.functions";
import { formatarTelefone } from "@/lib/atendimento/texto";

export const Route = createFileRoute("/atendimento/conversas")({
  validateSearch: (s: Record<string, unknown>): { c?: string } => ({
    c: typeof s.c === "string" && /^[0-9a-f-]{36}$/i.test(s.c) ? s.c : undefined,
  }),
  head: () => ({
    meta: [{ title: `Conversas | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{() => <Conversas />}</AtdProtegido>,
});

type Filtro = "responder" | "equipe" | "todas";

const ATUALIZA_LISTA_MS = 8_000;
const ATUALIZA_CONVERSA_MS = 4_000;

function nomeDo(c: { nome: string | null; telefone: string | null }) {
  return c.nome || formatarTelefone(c.telefone) || "Cliente";
}

function quando(iso: string | null, agora: Date): string {
  if (!iso) return "";
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("pt-BR");
  if (dia(d) === dia(agora))
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const ontem = new Date(agora.getTime() - 86400_000);
  if (dia(d) === dia(ontem)) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function hora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

const ROTULO_TIPO: Record<string, string> = {
  imagem: "📷 Foto",
  video: "🎥 Vídeo",
  audio: "🎤 Áudio",
  documento: "📄 Documento",
  localizacao: "📍 Localização",
  outro: "Mensagem",
};

function previa(u: ItemConversa["ultima"]): string {
  if (!u) return "";
  const prefixo = u.origem === "robo" ? "Robô: " : u.origem === "equipe" ? "Equipe: " : "";
  const texto = u.texto?.split("\n")[0] || ROTULO_TIPO[u.tipo] || "";
  return prefixo + texto;
}

function Conversas() {
  const { c: abertaId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const listar = useServerFn(atdListarConversas);
  const lista = useQuery({
    queryKey: ["atd-conversas"],
    queryFn: () => listar(),
    refetchInterval: ATUALIZA_LISTA_MS,
  });
  const [filtro, setFiltro] = useState<Filtro>("responder");
  const [busca, setBusca] = useState("");
  const agora = new Date(lista.dataUpdatedAt || Date.now());

  const itens = useMemo(() => lista.data ?? [], [lista.data]);
  const paraResponder = itens.filter((c) =>
    precisaResposta(c, c.ultima?.origem ?? null, agora),
  ).length;
  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const digitos = q.replace(/\D/g, "");
    const t = new Date(lista.dataUpdatedAt || Date.now());
    return itens.filter((c) => {
      if (filtro === "responder" && !precisaResposta(c, c.ultima?.origem ?? null, t)) return false;
      if (filtro === "equipe" && situacaoDaConversa(c, t).tipo !== "equipe") return false;
      if (!q) return true;
      return (
        (c.contato.nome ?? "").toLowerCase().includes(q) ||
        (digitos.length >= 3 && (c.contato.telefone ?? "").includes(digitos)) ||
        c.contato.etiquetas.some((e) => e.toLowerCase().includes(q))
      );
    });
  }, [itens, filtro, busca, lista.dataUpdatedAt]);

  const abrir = (id: string | undefined) => void navigate({ search: id ? { c: id } : {} });

  return (
    <div className="flex h-dvh flex-col bg-background">
      <AtdTopo />
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 border-x">
        <aside
          className={cn(
            "flex min-h-0 w-full flex-col border-r md:w-80 md:shrink-0",
            abertaId && "hidden md:flex",
          )}
        >
          <div className="space-y-3 border-b p-3">
            <div className="flex items-center justify-between">
              <Link
                to="/atendimento"
                className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="mr-1 h-4 w-4" /> Painel
              </Link>
              <h1 className="font-semibold">Conversas</h1>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Nome, telefone ou etiqueta"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <div className="flex gap-1 text-sm">
              {(
                [
                  ["responder", `Para responder${paraResponder ? ` (${paraResponder})` : ""}`],
                  ["equipe", "Com a equipe"],
                  ["todas", "Todas"],
                ] as const
              ).map(([v, r]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFiltro(v)}
                  className={cn(
                    "rounded-full px-3 py-1 transition-colors",
                    filtro === v ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {lista.isLoading ? (
              <Loader2 className="m-4 h-5 w-5 animate-spin text-muted-foreground" />
            ) : lista.error ? (
              <p className="p-4 text-sm text-destructive">
                {lista.error instanceof Error ? lista.error.message : "Não foi possível carregar."}
              </p>
            ) : visiveis.length === 0 ? (
              <ListaVazia filtro={filtro} temConversas={itens.length > 0} busca={!!busca.trim()} />
            ) : (
              <ul>
                {visiveis.map((c) => {
                  const equipe = situacaoDaConversa(c, agora).tipo === "equipe";
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => abrir(c.id)}
                        className={cn(
                          "flex w-full gap-3 border-b px-3 py-3 text-left transition-colors hover:bg-muted/60",
                          abertaId === c.id && "bg-muted",
                        )}
                      >
                        <Avatar nome={nomeDo(c.contato)} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-medium">{nomeDo(c.contato)}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {quando(c.ultimaEm, agora)}
                            </span>
                          </span>
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm text-muted-foreground">
                              {previa(c.ultima)}
                            </span>
                            {c.naoLidas > 0 ? (
                              <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 text-xs font-medium text-white">
                                {c.naoLidas}
                              </span>
                            ) : null}
                          </span>
                          {equipe ? (
                            <span className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                              <Hand className="h-3 w-3" /> Com a equipe
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        <section className={cn("min-h-0 flex-1 flex-col", abertaId ? "flex" : "hidden md:flex")}>
          {abertaId ? (
            <Conversa
              key={abertaId}
              id={abertaId}
              itens={itens}
              onVoltar={() => abrir(undefined)}
            />
          ) : (
            <div className="m-auto max-w-xs p-6 text-center text-sm text-muted-foreground">
              <Inbox className="mx-auto mb-2 h-8 w-8" />
              Escolha uma conversa. Em “Para responder” ficam as que o robô passou para a equipe e
              estão esperando resposta.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function ListaVazia({
  filtro,
  temConversas,
  busca,
}: {
  filtro: Filtro;
  temConversas: boolean;
  busca: boolean;
}) {
  const texto = busca
    ? "Nada encontrado com essa busca."
    : !temConversas
      ? "Nenhuma conversa ainda. Quando um cliente escrever no WhatsApp conectado, ela aparece aqui."
      : filtro === "responder"
        ? "Ninguém esperando resposta. O robô está dando conta."
        : filtro === "equipe"
          ? "Nenhuma conversa com a equipe agora."
          : "Nenhuma conversa.";
  return (
    <div className="p-4 text-sm text-muted-foreground">
      <p>{texto}</p>
      {!temConversas && !busca ? (
        <Link to="/atendimento/canais" className="mt-2 inline-block underline">
          Ver os canais
        </Link>
      ) : null}
    </div>
  );
}

function Avatar({ nome }: { nome: string }) {
  const letra =
    nome
      .trim()
      .replace(/^[^\p{L}\d]+/u, "")
      .charAt(0)
      .toUpperCase() || "?";
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-medium text-primary">
      {letra}
    </span>
  );
}

function Conversa({
  id,
  itens,
  onVoltar,
}: {
  id: string;
  itens: ItemConversa[];
  onVoltar: () => void;
}) {
  const qc = useQueryClient();
  const obter = useServerFn(atdObterConversa);
  const marcar = useServerFn(atdMarcarLida);
  const assumir = useServerFn(atdAssumirConversa);
  const devolver = useServerFn(atdDevolverAoRobo);
  const enviar = useServerFn(atdEnviarMensagem);
  const dados = useQuery({
    queryKey: ["atd-conversa", id],
    queryFn: () => obter({ data: { id } }),
    refetchInterval: ATUALIZA_CONVERSA_MS,
  });
  const [antigas, setAntigas] = useState<MensagemConversa[]>([]);
  const [temMaisAntigas, setTemMaisAntigas] = useState<boolean | null>(null);
  const [carregandoAntigas, setCarregandoAntigas] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mudando, setMudando] = useState(false);
  const [contatoAberto, setContatoAberto] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  const ultimoId = useRef<number | null>(null);

  const naoLidas = itens.find((c) => c.id === id)?.naoLidas ?? 0;
  useEffect(() => {
    if (naoLidas > 0 && dados.data)
      void marcar({ data: { id } }).then(() =>
        qc.invalidateQueries({ queryKey: ["atd-conversas"] }),
      );
  }, [naoLidas, dados.data, id, marcar, qc]);

  const c = dados.data;
  const mensagens = useMemo(() => {
    const recentes = c?.mensagens ?? [];
    const primeira = recentes[0]?.id ?? Infinity;
    return [...antigas.filter((m) => m.id < primeira), ...recentes];
  }, [antigas, c?.mensagens]);

  // Rola para o fim quando chega mensagem nova e a pessoa já estava lá embaixo.
  useEffect(() => {
    const ultimo = mensagens[mensagens.length - 1]?.id ?? null;
    if (ultimo === ultimoId.current) return;
    const el = rolagem.current;
    const perto =
      !el || ultimoId.current === null || el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    ultimoId.current = ultimo;
    if (perto) fim.current?.scrollIntoView({ block: "end" });
  }, [mensagens]);

  async function carregarAntigas() {
    const primeira = mensagens[0]?.id;
    if (!primeira) return;
    setCarregandoAntigas(true);
    const el = rolagem.current;
    const altura = el?.scrollHeight ?? 0;
    try {
      const r = await obter({ data: { id, antesDe: primeira } });
      setAntigas((a) => [...r.mensagens, ...a]);
      setTemMaisAntigas(r.temMais);
      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - altura;
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar.");
    } finally {
      setCarregandoAntigas(false);
    }
  }

  async function atualizar() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["atd-conversa", id] }),
      qc.invalidateQueries({ queryKey: ["atd-conversas"] }),
    ]);
  }

  async function mudar(acao: "assumir" | "devolver") {
    setMudando(true);
    try {
      await (acao === "assumir" ? assumir : devolver)({ data: { id } });
      toast.success(
        acao === "assumir"
          ? `Você assumiu: o robô fica quieto nesta conversa por ${dados.data?.horasPausa ?? 12} h.`
          : "Devolvida ao robô: a próxima mensagem do cliente começa pelo Início.",
      );
      await atualizar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível.");
    } finally {
      setMudando(false);
    }
  }

  async function mandar() {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    try {
      const r = await enviar({ data: { id, texto: t } });
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      setTexto("");
      await atualizar();
      fim.current?.scrollIntoView({ block: "end" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setEnviando(false);
    }
  }

  if (dados.isLoading)
    return <Loader2 className="m-auto h-6 w-6 animate-spin text-muted-foreground" />;
  if (dados.error || !c)
    return (
      <div className="m-auto p-6 text-center text-sm">
        <p className="text-destructive">
          {dados.error instanceof Error ? dados.error.message : "Conversa não encontrada."}
        </p>
        <Button variant="link" onClick={onVoltar}>
          Voltar
        </Button>
      </div>
    );

  const situacao = situacaoDaConversa(c, new Date(dados.dataUpdatedAt || Date.now()));
  const mostrarCarregar = temMaisAntigas ?? c.temMais;

  return (
    <>
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onVoltar}>
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <button
          type="button"
          onClick={() => setContatoAberto(true)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Avatar nome={nomeDo(c.contato)} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{nomeDo(c.contato)}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {situacao.tipo === "equipe"
                ? `Com a equipe · o robô volta às ${hora(situacao.ate)}${
                    new Date(situacao.ate).toDateString() !== new Date().toDateString()
                      ? ` de ${new Date(situacao.ate).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`
                      : ""
                  }`
                : "Robô atendendo"}
              {c.contato.telefone && c.contato.nome
                ? ` · ${formatarTelefone(c.contato.telefone)}`
                : ""}
            </span>
          </span>
        </button>
        {situacao.tipo === "equipe" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={mudando}
            onClick={() => void mudar("devolver")}
          >
            <Bot className="mr-1.5 h-4 w-4" /> Devolver ao robô
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={mudando}
            onClick={() => void mudar("assumir")}
          >
            <Hand className="mr-1.5 h-4 w-4" /> Assumir
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Dados do contato"
          onClick={() => setContatoAberto(true)}
        >
          <UserRound className="h-5 w-5" />
        </Button>
      </header>

      <div ref={rolagem} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 px-3 py-4">
        {mostrarCarregar ? (
          <div className="text-center">
            <Button
              variant="ghost"
              size="sm"
              disabled={carregandoAntigas}
              onClick={() => void carregarAntigas()}
            >
              {carregandoAntigas ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Mensagens anteriores
            </Button>
          </div>
        ) : null}
        {mensagens.map((m, i) => {
          const anterior = mensagens[i - 1];
          const novoDia =
            !anterior || new Date(anterior.em).toDateString() !== new Date(m.em).toDateString();
          return (
            <div key={m.id}>
              {novoDia ? (
                <p className="my-3 text-center text-xs text-muted-foreground">
                  {new Date(m.em).toLocaleDateString("pt-BR", {
                    weekday: "long",
                    day: "2-digit",
                    month: "long",
                  })}
                </p>
              ) : null}
              <Balao m={m} />
            </div>
          );
        })}
        <div ref={fim} />
      </div>

      <footer className="border-t p-3">
        {c.envio.pode ? (
          <div className="flex items-end gap-2">
            <Textarea
              rows={1}
              value={texto}
              placeholder="Escreva a resposta"
              className="max-h-40 min-h-10 resize-none"
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void mandar();
                }
              }}
            />
            <Button
              size="icon"
              aria-label="Enviar"
              disabled={enviando || !texto.trim()}
              onClick={() => void mandar()}
            >
              {enviando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{c.envio.motivo}</p>
        )}
        {c.envio.pode && situacao.tipo !== "equipe" ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Ao responder, você assume: o robô fica quieto nesta conversa por {c.horasPausa}{" "}
            {c.horasPausa === 1 ? "hora" : "horas"}.
          </p>
        ) : null}
      </footer>

      <PainelContato
        aberto={contatoAberto}
        onFechar={() => setContatoAberto(false)}
        conversa={c}
        onSalvo={atualizar}
      />
    </>
  );
}

function Balao({ m }: { m: MensagemConversa }) {
  const minha = m.direcao === "saida";
  const url = m.midia?.url;
  const midia =
    url && m.tipo === "imagem" ? (
      <a href={url} target="_blank" rel="noreferrer">
        <img src={url} alt="" className="mb-1 max-h-64 rounded-md" loading="lazy" />
      </a>
    ) : url && m.tipo === "video" ? (
      <video src={url} controls className="mb-1 max-h-64 rounded-md" preload="metadata" />
    ) : url && m.tipo === "audio" ? (
      <audio src={url} controls className="mb-1 w-60" preload="none" />
    ) : url && m.tipo === "documento" ? (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="mb-1 flex items-center gap-1 underline"
      >
        <FileText className="h-4 w-4" /> {m.midia?.nome ?? "Documento"}
      </a>
    ) : null;
  const semTexto = !m.texto && !midia;
  return (
    <div className={cn("flex", minha ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm sm:max-w-[70%]",
          !minha && "rounded-tl-sm bg-card",
          minha && m.origem === "robo" && "rounded-tr-sm bg-emerald-100 dark:bg-emerald-950",
          minha && m.origem === "equipe" && "rounded-tr-sm bg-sky-100 dark:bg-sky-950",
        )}
      >
        {minha ? (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            {m.origem === "robo" ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}
            {m.origem === "robo" ? "Robô" : "Equipe"}
          </p>
        ) : null}
        {midia}
        {m.tipo === "localizacao" && !url ? (
          <p className="flex items-center gap-1">
            <MapPin className="h-4 w-4" /> {m.texto || "Localização"}
          </p>
        ) : m.texto ? (
          <p className="whitespace-pre-wrap break-words">{m.texto}</p>
        ) : semTexto ? (
          <p className="text-muted-foreground">{ROTULO_TIPO[m.tipo] ?? "Mensagem"}</p>
        ) : null}
        <p className="mt-0.5 text-right text-[11px] text-muted-foreground">{hora(m.em)}</p>
      </div>
    </div>
  );
}

function PainelContato({
  aberto,
  onFechar,
  conversa,
  onSalvo,
}: {
  aberto: boolean;
  onFechar: () => void;
  conversa: ConversaAberta;
  onSalvo: () => Promise<void>;
}) {
  const salvar = useServerFn(atdSalvarContato);
  const [nome, setNome] = useState("");
  const [etiquetas, setEtiquetas] = useState("");
  const [nota, setNota] = useState("");
  const [salvando, setSalvando] = useState(false);

  // Preenche ao abrir (e não a cada atualização da conversa, para não apagar o que está sendo digitado).
  useEffect(() => {
    if (!aberto) return;
    setNome(conversa.contato.nome ?? "");
    setEtiquetas(conversa.contato.etiquetas.join(", "));
    setNota(conversa.contato.nota ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [aberto]);

  async function gravar() {
    setSalvando(true);
    try {
      await salvar({
        data: {
          conversaId: conversa.id,
          nome,
          nota,
          etiquetas: etiquetas
            .split(",")
            .map((e) => e.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 20),
        },
      });
      toast.success("Contato salvo.");
      await onSalvo();
      onFechar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <SheetContent className="w-full space-y-4 overflow-y-auto sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>Contato</SheetTitle>
          <SheetDescription>
            {formatarTelefone(conversa.contato.telefone) || "Telefone escondido pelo WhatsApp"}
          </SheetDescription>
        </SheetHeader>
        <Campo rotulo="Nome">
          <Input value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <Campo
          rotulo="Etiquetas"
          dica="Separadas por vírgula. O bloco Condição do fluxo também lê estas etiquetas."
        >
          <Input value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} />
        </Campo>
        <Campo
          rotulo="Anotações"
          dica="Só a equipe vê. O bloco Etiqueta do fluxo também escreve aqui."
        >
          <Textarea
            rows={8}
            value={nota}
            maxLength={4000}
            onChange={(e) => setNota(e.target.value)}
          />
        </Campo>
        <Button onClick={() => void gravar()} disabled={salvando} className="w-full">
          {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Salvar
        </Button>
      </SheetContent>
    </Sheet>
  );
}
