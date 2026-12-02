import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { SiteShell } from "@/components/site/layout";
import { Container, Eyebrow } from "@/components/site/primitives";
import { unsubscribeProspect } from "@/lib/admin/prospecting";

// Link "não quero receber" dos e-mails de prospecção: registra o pedido (Edge Function prospeccao, ação "sair") e a
// empresa nunca mais recebe envios da AMT, nem por e-mail nem por WhatsApp.

export const Route = createFileRoute("/descadastro")({
  validateSearch: (s: Record<string, unknown>): { t?: string } => ({ t: typeof s.t === "string" ? s.t.slice(0, 120) : undefined }),
  head: () => ({ meta: [{ title: "Descadastro — AMT Sistemas" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: UnsubscribePage,
});

function UnsubscribePage() {
  const { t } = Route.useSearch();
  const [state, setState] = useState<"loading" | "done" | "error">(t ? "loading" : "error");
  const [error, setError] = useState(t ? "" : "Link inválido.");

  useEffect(() => {
    if (!t) return;
    unsubscribeProspect(t)
      .then(() => setState("done"))
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Não foi possível concluir o descadastro.");
        setState("error");
      });
  }, [t]);

  return (
    <SiteShell>
      <Container className="max-w-xl py-16 sm:py-24">
        <Eyebrow>Contato</Eyebrow>
        {state === "loading" ? (
          <h1 className="mt-4 text-2xl font-extrabold text-[var(--brand-navy)]">Registrando o seu pedido…</h1>
        ) : state === "done" ? (
          <>
            <h1 className="mt-4 text-2xl font-extrabold text-[var(--brand-navy)]">Pronto, você não receberá novos contatos.</h1>
            <p className="mt-3 text-muted-foreground">
              Removemos o seu e-mail e o seu WhatsApp da nossa lista de prospecção. Desculpe o incômodo.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-2xl font-extrabold text-[var(--brand-navy)]">Não conseguimos concluir o descadastro.</h1>
            <p className="mt-3 text-muted-foreground">
              {error} Responda ao e-mail com a palavra SAIR que removemos o seu contato manualmente.
            </p>
          </>
        )}
      </Container>
    </SiteShell>
  );
}
