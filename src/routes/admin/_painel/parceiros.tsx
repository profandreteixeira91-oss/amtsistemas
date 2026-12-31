import { createFileRoute } from "@tanstack/react-router";

import { AffiliatesWorkspace } from "@/components/admin/AffiliatesWorkspace";

// ?parceiro=<id> guarda o parceiro aberto (recarregar e mandar o link mantêm a tela).
export const Route = createFileRoute("/admin/_painel/parceiros")({
  validateSearch: (s: Record<string, unknown>): { parceiro?: string } => ({
    parceiro:
      typeof s.parceiro === "string" && /^[0-9a-f-]{36}$/i.test(s.parceiro)
        ? s.parceiro
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Parceiros — Control Center AMT" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ParceirosRoute,
});

function ParceirosRoute() {
  const { parceiro } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AffiliatesWorkspace
      selectedId={parceiro}
      onSelect={(id) => void navigate({ search: { parceiro: id }, replace: true })}
    />
  );
}
