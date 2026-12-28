import { createFileRoute } from "@tanstack/react-router";

// Aviso assinado da AMT Pagamentos (núcleo de cobrança) para a mensalidade do AMT Assist. Sem a assinatura do segredo
// AMTPAG_SEGREDO, 401; o estado da cobrança que vem no aviso é espelhado em atd_pagamentos (cobranca.server.ts).
export const Route = createFileRoute("/api/public/atendimento/amtpag")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const corpo = await request.text();
        if (corpo.length > 100_000) return Response.json({ ok: false }, { status: 413 });
        const { processarAvisoNucleo } = await import("@/lib/atendimento/cobranca.server");
        const r = await processarAvisoNucleo(
          request.headers.get("x-amt-data"),
          request.headers.get("x-amt-assinatura"),
          corpo,
        );
        return Response.json(r.corpo, { status: r.status });
      },
    },
  },
});
