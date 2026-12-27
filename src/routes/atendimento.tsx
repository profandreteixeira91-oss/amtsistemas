// Layout de toda a área /atendimento: só aplica o tema (claro/escuro) do AMT Assist; cada tela monta a própria moldura.
import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AplicarTemaAtd } from "@/components/atendimento/tema";

export const Route = createFileRoute("/atendimento")({
  head: () => ({
    meta: [{ name: "application-name", content: "AMT Assist" }],
    links: [
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/brand/assist-icone-32.png" },
      { rel: "apple-touch-icon", href: "/brand/assist-icone-180.png" },
    ],
  }),
  component: () => (
    <>
      <AplicarTemaAtd />
      <Outlet />
    </>
  ),
});
