import { createFileRoute } from "@tanstack/react-router";

import { pageHead } from "@/lib/seo";
import { VIVA_ROTA, VivaRotaLegalPage } from "@/components/site/viva-rota-legal";

export const Route = createFileRoute("/viva-rota-dos-milagres/termos")({
  head: () =>
    pageHead({
      title: `Termos de uso — ${VIVA_ROTA.name}`,
      description: `Termos de uso do app ${VIVA_ROTA.name}, desenvolvido pela AMT Sistemas.`,
      path: "/viva-rota-dos-milagres/termos",
    }),
  component: () => <VivaRotaLegalPage doc={VIVA_ROTA.terms} eyebrow={VIVA_ROTA.name} />,
});
