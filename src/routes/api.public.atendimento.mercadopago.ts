import { createFileRoute } from "@tanstack/react-router";

// Aviso do Mercado Pago para a mensalidade do AMT Assist. Cada fatura manda o endereço com ?t=ATD_MP_WEBHOOK_TOKEN
// (sem ele, 401); o pagamento é sempre buscado de novo na API do Mercado Pago (cobranca.server.ts). O aviso antigo
// (IPN) chega só com ?topic=payment&id=..., sem corpo.
export const Route = createFileRoute("/api/public/atendimento/mercadopago")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const texto = await request.text();
        let payload: unknown = null;
        if (texto) {
          try {
            payload = JSON.parse(texto);
          } catch {
            return Response.json({ ok: false }, { status: 400 });
          }
        }
        const { processarWebhookMercadoPago } = await import("@/lib/atendimento/cobranca.server");
        const r = await processarWebhookMercadoPago(url.searchParams.get("t"), url, payload);
        return Response.json(r.corpo, { status: r.status });
      },
    },
  },
});
