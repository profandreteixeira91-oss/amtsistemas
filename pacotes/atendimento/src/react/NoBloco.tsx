// Caixa de um bloco no desenho do fluxo: entrada em cima, uma bolinha de saída para cada caminho.
import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { AlertCircle, AlertTriangle } from "lucide-react";
import { NOMES_BLOCOS, type Bloco } from "../fluxo.ts";
import { resumoBloco, saidas } from "../grafo.ts";
import { cn } from "./ui/utils.ts";
import { VISUAL_BLOCOS } from "./blocos-visual.ts";
import { useAdaptador } from "./adaptador.tsx";

export type DadosNo = {
  bloco: Bloco;
  erro: boolean;
  aviso: boolean;
  /** A conversa do simulador está parada neste bloco (menu ou pergunta esperando resposta). */
  simulando?: boolean;
};
export type NoFluxo = Node<DadosNo, "bloco">;

const BOLINHA = "!h-3.5 !w-3.5 !border-[3px] !border-card transition-transform hover:!scale-125";

function NoBlocoBase({ data, selected }: NodeProps<NoFluxo>) {
  const { bloco, erro, aviso, simulando } = data;
  const visual = VISUAL_BLOCOS[bloco.tipo];
  const Icone = visual.icone;
  const lista = saidas(bloco);
  const unica = lista.length === 1 && !lista[0].rotulo;
  const titulo = bloco.titulo?.trim();
  const { consultas } = useAdaptador();
  const resumo =
    bloco.tipo === "consulta" && bloco.fonte
      ? `Consulta: ${consultas?.fontes.find((f) => f.fonte === bloco.fonte)?.nome ?? bloco.fonte}`
      : resumoBloco(bloco);

  return (
    <div
      className={cn(
        "relative w-64 rounded-2xl border bg-card text-card-foreground",
        "shadow-[var(--shadow-elegant)] transition-[box-shadow,border-color] duration-200",
        erro ? "border-destructive/70" : aviso ? "border-amber-500/60" : "border-border",
        !selected && !erro && !aviso && "hover:border-foreground/20",
        selected &&
          "border-primary/80 shadow-[0_0_0_1px_var(--primary),0_14px_40px_-12px_oklch(0.78_0.16_75/0.45)]",
        simulando && "shadow-[0_0_0_3px_rgb(16_185_129/0.55),0_0_32px_-6px_rgb(16_185_129/0.6)]",
      )}
    >
      {/* faixa com a cor do tipo */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-5 top-0 h-[2px] rounded-full"
        style={{ background: `linear-gradient(90deg, transparent, ${visual.hex}, transparent)` }}
      />
      {bloco.tipo !== "inicio" ? (
        <Handle
          type="target"
          position={Position.Top}
          className={cn(BOLINHA, "!bg-muted-foreground")}
        />
      ) : null}

      <div className="flex items-center gap-2.5 px-3 pb-2 pt-3">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-foreground/10",
            visual.cor,
          )}
        >
          <Icone className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">
            {titulo || NOMES_BLOCOS[bloco.tipo]}
          </p>
          {titulo ? (
            <p
              className="truncate text-[10px] font-medium uppercase tracking-wider"
              style={{ color: visual.hex }}
            >
              {NOMES_BLOCOS[bloco.tipo]}
            </p>
          ) : null}
        </div>
        {erro ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-label="Tem pendência" />
        ) : aviso ? (
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-label="Tem aviso"
          />
        ) : null}
      </div>

      {simulando ? (
        <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-emerald-950 shadow">
          No simulador
        </span>
      ) : null}

      <p className="mx-3 mb-3 line-clamp-3 whitespace-pre-line rounded-lg bg-foreground/[0.03] px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
        {resumo}
      </p>
      {bloco.tipo === "mensagem" && bloco.midia?.tipo === "imagem" ? (
        <img
          src={bloco.midia.url}
          alt=""
          className="mx-3 -mt-1 mb-3 h-20 w-[calc(100%-1.5rem)] rounded-lg object-cover ring-1 ring-foreground/10"
        />
      ) : null}

      {unica ? (
        <Handle
          id={lista[0].chave}
          type="source"
          position={Position.Bottom}
          className={cn(BOLINHA, lista[0].destino ? "!bg-primary" : "!bg-muted-foreground/70")}
        />
      ) : lista.length ? (
        <ul className="space-y-0.5 border-t border-border px-3 py-2">
          {lista.map((s) => (
            <li
              key={s.chave}
              className={cn(
                "relative py-1 pl-2 pr-1 text-right text-[11px]",
                s.destino ? "text-foreground/85" : "text-muted-foreground",
              )}
            >
              <span className="block truncate">{s.rotulo}</span>
              <Handle
                id={s.chave}
                type="source"
                position={Position.Right}
                className={cn(
                  BOLINHA,
                  "!-right-[19px]",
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
