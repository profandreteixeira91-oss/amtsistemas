import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ReactFlowProvider } from "@xyflow/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ATD_NOME, AtdProtegido } from "@/components/atendimento/atd-ui";
import { EditorFluxo } from "@/components/atendimento/editor/EditorFluxo";
import { atdObterFluxo } from "@/lib/atendimento/fluxos.functions";

export const Route = createFileRoute("/atendimento/fluxos/$id")({
  head: () => ({
    meta: [{ title: `Editor de fluxo | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AtdProtegido>{() => <Editor />}</AtdProtegido>,
});

function Editor() {
  const { id } = Route.useParams();
  const obter = useServerFn(atdObterFluxo);
  // Sem recarregar sozinho: o editor guarda o estado local e salva por conta própria.
  const fluxo = useQuery({
    queryKey: ["atd-fluxo", id],
    queryFn: () => obter({ data: { id } }),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (fluxo.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!fluxo.data) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p>Não encontrei este fluxo.</p>
        <Button asChild variant="outline">
          <Link to="/atendimento/fluxos">Voltar para os fluxos</Link>
        </Button>
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <EditorFluxo inicial={fluxo.data} />
    </ReactFlowProvider>
  );
}
