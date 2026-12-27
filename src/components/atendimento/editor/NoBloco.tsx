// Caixa de um bloco no desenho do fluxo: entrada em cima, uma bolinha de saída para cada caminho.
import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { NOMES_BLOCOS, type Bloco } from "@/lib/atendimento/fluxo";
import { resumoBloco, saidas } from "@/lib/atendimento/grafo";
import { cn } from "@/lib/utils";
import { VISUAL_BLOCOS } from "./blocos-visual";

export type DadosNo = {
  bloco: Bloco;
  erro: boolean;
  aviso: boolean;
  /** A conversa do simulador está parada neste bloco (menu ou pergunta esperando resposta). */
  simulando?: boolean;
};
export type NoFluxo = Node<DadosNo, "bloco">;

function NoBlocoBase({ data, selected }: NodeProps<NoFluxo>) {
  const { bloco, erro, aviso, simulando } = data;
  const visual = VISUAL_BLOCOS[bloco.tipo];
  const Icone = visual.icone;
  const lista = saidas(bloco);
  const unica = lista.length === 1 && !lista[0].rotulo;

  return (
    <div
      className={cn(
        "w-64 rounded-xl border bg-card text-card-foreground shadow-sm transition-shadow",
        selected && "ring-2 ring-primary",
        simulando && "ring-4 ring-emerald-500/60",
        erro ? "border-destructive" : aviso ? "border-amber-500/70" : "border-border",
      )}
    >
      {bloco.tipo !== "inicio" ? (
        <Handle
          type="target"
          position={Position.Top}
          className="!h-3 !w-3 !border-2 !border-background !bg-muted-foreground"
        />
      ) : null}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <span
          className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", visual.cor)}
        >
          <Icone className="h-4 w-4" />
        </span>
        <span className="truncate text-sm font-medium">
          {bloco.titulo?.trim() || NOMES_BLOCOS[bloco.tipo]}
        </span>
      </div>
      <p className="line-clamp-3 whitespace-pre-line px-3 py-2 text-xs text-muted-foreground">
        {resumoBloco(bloco)}
      </p>
      {bloco.tipo === "mensagem" && bloco.midia?.tipo === "imagem" ? (
        <img
          src={bloco.midia.url}
          alt=""
          className="mx-3 mb-2 h-20 w-[calc(100%-1.5rem)] rounded-md object-cover"
        />
      ) : null}
      {unica ? (
        <Handle
          id={lista[0].chave}
          type="source"
          position={Position.Bottom}
          className="!h-3 !w-3 !border-2 !border-background !bg-primary"
        />
      ) : lista.length ? (
        <ul className="space-y-1 border-t px-3 py-2">
          {lista.map((s) => (
            <li
              key={s.chave}
              className="relative pr-3 text-right text-[11px] text-muted-foreground"
            >
              <span className="block truncate">{s.rotulo}</span>
              <Handle
                id={s.chave}
                type="source"
                position={Position.Right}
                className={cn(
                  "!-right-[18px] !h-3 !w-3 !border-2 !border-background",
                  s.destino ? "!bg-primary" : "!bg-muted-foreground/60",
                )}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export const NoBloco = memo(NoBlocoBase);
