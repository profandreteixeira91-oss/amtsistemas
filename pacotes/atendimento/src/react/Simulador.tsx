// Simulador do editor: conversa de teste com o rascunho, usando o mesmo motor e a mesma saída do WhatsApp.
// Nada é salvo nem enviado; o PIX de teste usa a chave da empresa só para mostrar o QR.
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { Bot, DatabaseZap, Headset, MapPin, RotateCcw, Send, Tag, X } from "lucide-react";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select.tsx";
import type { Fluxo } from "../fluxo.ts";
import type { GradeHorario } from "../horario.ts";
import {
  proximoPasso,
  type Contexto,
  type Estado,
  type FluxoPublicado,
  type ResolverConsulta,
} from "../motor.ts";
import { useAdaptador, type FonteConsulta } from "./adaptador.tsx";
import type { ConfigPix } from "../pix.ts";
import { paraCanal, type EventoInterno, type MensagemCanal } from "../saida.ts";
import { cn } from "./ui/utils.ts";

type Linha =
  | { id: number; de: "cliente"; texto: string }
  | { id: number; de: "robo"; mensagem: MensagemCanal }
  | { id: number; de: "interno"; evento: EventoInterno }
  | { id: number; de: "aviso"; texto: string };

type ModoHorario = "real" | "aberto" | "fechado";

const MOTIVO: Record<"bloco" | "tentativas" | "laco", string> = {
  bloco: "pelo bloco Transferir",
  tentativas: "depois de respostas que o robô não entendeu",
  laco: "porque o caminho entrou em laço",
};

export function Simulador({
  fluxoId,
  nomeFluxo,
  fluxo,
  outros,
  nomeEmpresa,
  pix,
  horario,
  fuso,
  onBlocoAtual,
  onFechar,
}: {
  fluxoId: string;
  nomeFluxo: string;
  /** Rascunho já conferido (null = o formato tem erro e não dá para simular). */
  fluxo: Fluxo | null;
  outros: readonly { id: string; nome: string; ativo: boolean; publicado: Fluxo | null }[];
  nomeEmpresa: string;
  pix: ConfigPix | null;
  horario: GradeHorario | null;
  fuso: string;
  onBlocoAtual: (id: string | null) => void;
  onFechar: () => void;
}) {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [texto, setTexto] = useState("");
  const [contato, setContato] = useState("Maria Souza");
  const [modoHorario, setModoHorario] = useState<ModoHorario>("real");
  const { consultas, ocultarBlocos } = useAdaptador();
  // Sistema sem horário de atendimento (bloco escondido): não há o que simular no horário.
  const semHorario = !!ocultarBlocos?.includes("horario");
  /** Contato de teste das Consultas ("" = sem cadastro) e os dados dele já carregados. */
  const [contatoTeste, setContatoTeste] = useState("");
  const [resolver, setResolver] = useState<{ de: string; fn: ResolverConsulta } | null>(null);
  const [carregando, setCarregando] = useState(false);
  const conta = useRef(0);

  useEffect(() => {
    if (!consultas) return;
    let vivo = true;
    setCarregando(true);
    consultas
      .preparar(contatoTeste || null)
      .then((fn) => vivo && setResolver({ de: contatoTeste, fn }))
      .catch(() => vivo && setResolver(null))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [consultas, contatoTeste]);
  const fim = useRef<HTMLDivElement>(null);

  const contexto: Contexto | null = useMemo(() => {
    if (!fluxo) return null;
    // O rascunho entra como se fosse o único fluxo "de entrada": os outros só abrem pelo "Ir para".
    const outrosPublicados: FluxoPublicado[] = outros
      .filter((o) => o.publicado)
      .map((o) => ({
        id: o.id,
        nome: o.nome,
        ativo: true,
        fluxo: {
          ...o.publicado!,
          blocos: o.publicado!.blocos.map((b) =>
            b.tipo === "inicio" ? { ...b, gatilho: "palavra" as const, palavras: [] } : b,
          ),
        },
      }));
    return {
      fluxos: [{ id: fluxoId, nome: nomeFluxo, fluxo, ativo: true }, ...outrosPublicados],
      nomeEmpresa: nomeEmpresa || "sua empresa",
      nomeContato: contato.trim() || undefined,
      pix,
      horario,
      forcarHorario: modoHorario === "real" ? undefined : modoHorario,
      fuso,
      consultar: resolver?.de === contatoTeste ? resolver.fn : undefined,
    };
  }, [
    fluxo,
    outros,
    modoHorario,
    horario,
    fluxoId,
    nomeFluxo,
    nomeEmpresa,
    contato,
    pix,
    fuso,
    resolver,
    contatoTeste,
  ]);

  function trocarContato(id: string) {
    setContatoTeste(id);
    const c = consultas?.contatosTeste.find((x) => x.id === id);
    setContato(c ? c.nome : "Maria Souza");
    reiniciar();
  }

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [linhas]);

  useEffect(() => {
    onBlocoAtual(estado?.status === "robo" ? (estado.aguardando?.blocoId ?? null) : null);
  }, [estado, onBlocoAtual]);

  function reiniciar() {
    setLinhas([]);
    setEstado(null);
    onBlocoAtual(null);
  }

  function enviar(mensagem: string) {
    const t = mensagem.trim();
    if (!t || !contexto || carregando) return;
    const novas: Linha[] = [{ id: ++conta.current, de: "cliente", texto: t }];
    const r = proximoPasso(
      estado,
      { texto: t, recebidaEm: new Date(), primeiraDoContato: linhas.length === 0 },
      contexto,
    );
    for (const item of paraCanal(r.acoes)) {
      novas.push(
        item.para === "cliente"
          ? { id: ++conta.current, de: "robo", mensagem: item.mensagem }
          : { id: ++conta.current, de: "interno", evento: item.evento },
      );
    }
    if (!r.acoes.length) {
      novas.push({
        id: ++conta.current,
        de: "aviso",
        texto:
          estado?.status === "humano"
            ? "Sem resposta: a conversa está com a equipe. Toque em Recomeçar para testar de novo."
            : "Sem resposta: nenhum fluxo começa com essa mensagem (confira o gatilho do Início).",
      });
    }
    setLinhas((l) => [...l, ...novas]);
    setEstado(r.estado);
    setTexto("");
  }

  const opcoesMenu = useMemo(() => {
    if (!fluxo || estado?.status !== "robo" || estado.aguardando?.tipo !== "menu") return [];
    const b = fluxo.blocos.find((x) => x.id === estado.aguardando!.blocoId);
    return b?.tipo === "menu" ? b.opcoes.map((o, i) => ({ numero: i + 1, rotulo: o.rotulo })) : [];
  }, [fluxo, estado]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
          <Bot className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-tight">Testar o atendimento</p>
          <p className="truncate text-xs text-muted-foreground">
            Usa o rascunho. Nada é enviado nem salvo.
          </p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={reiniciar}
          aria-label="Recomeçar"
          title="Recomeçar"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button size="icon" variant="ghost" onClick={onFechar} aria-label="Fechar">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {consultas ? (
        <div className="border-b px-4 py-2">
          <Select value={contatoTeste || "_"} onValueChange={(v) => trocarContato(v === "_" ? "" : v)}>
            <SelectTrigger className="h-8 text-xs" aria-label="Quem está escrevendo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_">Contato sem cadastro (interessado)</SelectItem>
              {consultas.contatosTeste.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                  {c.detalhe ? ` · ${c.detalhe}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {carregando
              ? "Carregando os dados de verdade desse contato…"
              : "As Consultas usam os dados de verdade desse contato. Nada é gravado."}
          </p>
        </div>
      ) : null}

      <div className={cn("grid gap-2 border-b px-4 py-2", semHorario ? "grid-cols-1" : "grid-cols-2")}>
        <Input
          value={contato}
          onChange={(e) => setContato(e.target.value.slice(0, 60))}
          aria-label="Nome do cliente de teste"
          placeholder="Nome do cliente"
          className="h-8 text-xs"
        />
        {semHorario ? null : (
        <Select value={modoHorario} onValueChange={(v) => setModoHorario(v as ModoHorario)}>
          <SelectTrigger className="h-8 text-xs" aria-label="Horário na simulação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="real">Horário de agora</SelectItem>
            <SelectItem value="aberto">Dentro do horário</SelectItem>
            <SelectItem value="fechado">Fora do horário</SelectItem>
          </SelectContent>
        </Select>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-3 py-3 dark:bg-zinc-900">
        {!fluxo ? (
          <p className="rounded-lg bg-background/90 p-3 text-center text-xs">
            O fluxo tem campos incompletos. Resolva o que está marcado em vermelho para testar.
          </p>
        ) : linhas.length === 0 ? (
          <p className="rounded-lg bg-background/80 p-3 text-center text-xs text-muted-foreground">
            Escreva como se fosse um cliente (ex.: “oi”) para ver o que o robô responde.
          </p>
        ) : null}
        {linhas.map((l) => (
          <LinhaChat key={l.id} linha={l} fontes={consultas?.fontes ?? []} />
        ))}
        <div ref={fim} />
      </div>

      {opcoesMenu.length ? (
        <div className="flex gap-1.5 overflow-x-auto border-t px-3 py-2">
          {opcoesMenu.map((o) => (
            <Button
              key={o.numero}
              size="sm"
              variant="outline"
              className="h-7 shrink-0 text-xs"
              onClick={() => enviar(String(o.numero))}
            >
              {o.numero}. {o.rotulo}
            </Button>
          ))}
        </div>
      ) : null}

      <form
        className="flex gap-2 border-t px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
      >
        <Input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Mensagem do cliente"
          disabled={!fluxo || carregando}
          maxLength={1000}
          autoFocus
        />
        <Button type="submit" size="icon" disabled={!fluxo || !texto.trim()} aria-label="Enviar">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

function Bolha({ lado, children }: { lado: "cliente" | "robo"; children: React.ReactNode }) {
  return (
    <div className={cn("flex", lado === "cliente" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-line break-words rounded-lg px-3 py-2 text-sm shadow-sm",
          lado === "cliente"
            ? "bg-[#d9fdd3] text-zinc-900 dark:bg-emerald-800 dark:text-white"
            : "bg-background",
        )}
      >
        {children}
      </div>
    </div>
  );
}

function LinhaChat({ linha, fontes }: { linha: Linha; fontes: readonly FonteConsulta[] }) {
  if (linha.de === "cliente") return <Bolha lado="cliente">{linha.texto}</Bolha>;
  if (linha.de === "aviso")
    return (
      <p className="mx-auto max-w-[90%] rounded-md bg-amber-100 px-2 py-1 text-center text-[11px] text-amber-900">
        {linha.texto}
      </p>
    );
  if (linha.de === "interno") {
    const e = linha.evento;
    const texto =
      e.tipo === "transferir"
        ? `Conversa passada para a equipe ${MOTIVO[e.motivo]}. O robô para de responder.`
        : e.tipo === "encerrar"
          ? "Atendimento encerrado. A próxima mensagem do cliente recomeça."
          : e.tipo === "sistema"
            ? `O sistema registraria: ${fontes.find((f) => f.fonte === e.fonte)?.nome ?? e.fonte}${
                Object.keys(e.dados).length
                  ? ` (${Object.entries(e.dados)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(", ")})`
                  : ""
              }. No simulador nada é gravado`
            : [
              e.adicionar.length ? `Etiqueta: ${e.adicionar.join(", ")}` : "",
              e.remover.length ? `Tirou: ${e.remover.join(", ")}` : "",
              e.nota ? `Anotação: ${e.nota}` : "",
            ]
              .filter(Boolean)
              .join(" · ");
    const Icone = e.tipo === "etiquetas" ? Tag : e.tipo === "sistema" ? DatabaseZap : Headset;
    return (
      <p className="mx-auto flex max-w-[90%] items-start justify-center gap-1 rounded-md bg-background/80 px-2 py-1 text-center text-[11px] text-muted-foreground">
        <Icone className="mt-0.5 h-3 w-3 shrink-0" />
        <span>{texto} (só a equipe vê)</span>
      </p>
    );
  }
  const m = linha.mensagem;
  switch (m.tipo) {
    case "texto":
      return <Bolha lado="robo">{m.texto}</Bolha>;
    case "midia":
      return (
        <Bolha lado="robo">
          {m.midia.tipo === "imagem" ? (
            <img src={m.midia.url} alt="" className="mb-1 max-h-60 rounded-md" />
          ) : m.midia.tipo === "video" ? (
            <video src={m.midia.url} controls className="mb-1 max-h-60 rounded-md" />
          ) : m.midia.tipo === "audio" ? (
            <audio src={m.midia.url} controls className="mb-1 w-56" />
          ) : (
            <a href={m.midia.url} target="_blank" rel="noreferrer" className="mb-1 block underline">
              📄 {m.midia.nome ?? "Documento"}
            </a>
          )}
          {m.legenda}
        </Bolha>
      );
    case "localizacao":
      return (
        <Bolha lado="robo">
          <a
            href={`https://www.google.com/maps?q=${m.localizacao.latitude},${m.localizacao.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 underline"
          >
            <MapPin className="h-4 w-4" />
            {m.localizacao.nome ?? "Localização"}
          </a>
        </Bolha>
      );
    case "pix_qr":
      return (
        <Bolha lado="robo">
          <QrPix codigo={m.copiaECola} />
          {m.legenda}
        </Bolha>
      );
  }
}

function QrPix({ codigo }: { codigo: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(codigo, { margin: 1, width: 200, errorCorrectionLevel: "M" })
      .then((u) => vivo && setUrl(u))
      .catch(() => vivo && setUrl(null));
    return () => {
      vivo = false;
    };
  }, [codigo]);
  return url ? (
    <img src={url} alt="QR Code do PIX" className="mb-1 h-44 w-44 rounded bg-white p-1" />
  ) : null;
}
