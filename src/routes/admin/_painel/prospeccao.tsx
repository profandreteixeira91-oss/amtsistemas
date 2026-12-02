import { createFileRoute } from "@tanstack/react-router";

import { ProspectingWorkspace } from "@/components/admin/ProspectingWorkspace";

export const Route = createFileRoute("/admin/_painel/prospeccao")({
  head: () => ({ meta: [{ title: "Prospecção — Control Center AMT" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: ProspectingWorkspace,
});
