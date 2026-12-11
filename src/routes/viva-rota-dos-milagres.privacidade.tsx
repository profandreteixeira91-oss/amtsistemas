import { createFileRoute } from "@tanstack/react-router";

import { pageHead } from "@/lib/seo";
import { VIVA_ROTA, VivaRotaLegalPage } from "@/components/site/viva-rota-legal";

export const Route = createFileRoute("/viva-rota-dos-milagres/privacidade")({
  head: () =>
    pageHead({
      title: `Política de privacidade — ${VIVA_ROTA.name}`,
      description: `Como o app ${VIVA_ROTA.name} trata os seus dados (LGPD).`,
      path: "/viva-rota-dos-milagres/privacidade",
    }),
  component: () => <VivaRotaLegalPage doc={VIVA_ROTA.privacy} eyebrow={VIVA_ROTA.name} />,
});
