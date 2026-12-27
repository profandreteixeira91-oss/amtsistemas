// Endereço antigo da página do produto (o AMT Atende virou AMT Assist em 27/12/2026): redireciona de vez.
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/amt-atende")({
  beforeLoad: () => {
    throw redirect({ to: "/amt-assist", statusCode: 301 });
  },
});
