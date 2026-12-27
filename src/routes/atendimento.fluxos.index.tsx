import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, GitBranch, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ATD_NOME, AtdProtegido, AtdTopo } from "@/components/atendimento/atd-ui";
import {
  atdAtivarFluxo,
  atdCriarFluxo,
  atdExcluirFluxo,
  atdListarFluxos,
  type ResumoFluxo,
} from "@/lib/atendimento/fluxos.functions";

export const Route = createFileRoute("/atendimento/fluxos/")({
  head: () => ({
    meta: [
      { title: `Fluxos de atendimento | ${ATD_NOME}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <AtdProtegido>{() => <Fluxos />}</AtdProtegido>,
});

function Fluxos() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listar = useServerFn(atdListarFluxos);
  const criar = useServerFn(atdCriarFluxo);
  const ativar = useServerFn(atdAtivarFluxo);
  const excluir = useServerFn(atdExcluirFluxo);
  const [nome, setNome] = useState("");
  const [apagar, setApagar] = useState<ResumoFluxo | null>(null);

  const lista = useQuery({ queryKey: ["atd-fluxos"], queryFn: () => listar() });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["atd-fluxos"] });

  const novo = useMutation({
    mutationFn: (n: string) => criar({ data: { nome: n } }),
    onSuccess: (r) => navigate({ to: "/atendimento/fluxos/$id", params: { id: r.id } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não consegui criar o fluxo."),
  });
  const liga = useMutation({
    mutationFn: (v: { id: string; ativo: boolean }) => ativar({ data: v }),
    onSuccess: recarregar,
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não consegui mudar agora."),
  });
  const apaga = useMutation({
    mutationFn: (id: string) => excluir({ data: { id } }),
    onSuccess: () => {
      setApagar(null);
      recarregar();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não consegui excluir agora."),
  });

  const admin = lista.data?.admin ?? false;
  const fluxos = lista.data?.fluxos ?? [];

  return (
    <div className="min-h-dvh bg-background">
      <AtdTopo />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <div>
          <Link
            to="/atendimento"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="mr-1 h-4 w-4" /> Painel
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Fluxos de atendimento</h1>
          <p className="text-sm text-muted-foreground">
            Cada fluxo é um caminho que o robô segue. Um fluxo com início em “qualquer mensagem”
            atende todo mundo; outros podem abrir por palavra-chave (ex.: “reserva”).
          </p>
        </div>

        {admin ? (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nome.trim()) novo.mutate(nome.trim());
            }}
          >
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome do fluxo (ex.: Atendimento principal)"
              maxLength={80}
              className="max-w-sm"
            />
            <Button type="submit" disabled={!nome.trim() || novo.isPending}>
              {novo.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              Criar em branco
            </Button>
            <Button asChild variant="default" className="sm:ml-auto">
              <Link to="/atendimento/fluxos/novo">
                <Sparkles className="mr-2 h-4 w-4" />
                Começar por um modelo
              </Link>
            </Button>
          </form>
        ) : null}

        {lista.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : lista.error ? (
          <p className="text-sm text-destructive">Não consegui carregar os fluxos.</p>
        ) : fluxos.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <GitBranch className="mx-auto mb-2 h-6 w-6" />
            <p>Nenhum fluxo ainda.</p>
            {admin ? (
              <Button asChild className="mt-4">
                <Link to="/atendimento/fluxos/novo">
                  <Sparkles className="mr-2 h-4 w-4" />
                  Montar pelo modelo do meu negócio
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {fluxos.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link to="/atendimento/fluxos/$id" params={{ id: f.id }} className="min-w-0 flex-1">
                  <p className="truncate font-medium hover:underline">{f.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {f.publicadoEm
                      ? `Publicado em ${new Date(f.publicadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
                      : "Ainda não publicado"}
                    {f.publicadoEm && f.pendente ? " · tem mudanças não publicadas" : ""}
                  </p>
                </Link>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={f.ativo}
                    disabled={!admin || !f.publicadoEm || liga.isPending}
                    onCheckedChange={(ativo) => liga.mutate({ id: f.id, ativo })}
                    aria-label={f.ativo ? "Desligar fluxo" : "Ligar fluxo"}
                  />
                  {f.ativo ? "Ligado" : "Desligado"}
                </label>
                {admin ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setApagar(f)}
                    aria-label={`Excluir ${f.nome}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </main>

      <AlertDialog open={!!apagar} onOpenChange={(v) => !v && setApagar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{apagar?.nome}”?</AlertDialogTitle>
            <AlertDialogDescription>
              O robô para de usar este fluxo na hora. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (apagar) apaga.mutate(apagar.id);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
