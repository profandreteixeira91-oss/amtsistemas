import { createFileRoute } from "@tanstack/react-router";

// Webhook da Evolution para o canal de WhatsApp de uma empresa do AMT Atende. Autenticado pelo segredo do canal
// (cabeçalho x-atd-token, gravado no webhook ao conectar); o processamento fica em whatsapp.server.ts.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/atendimento/whatsapp/$canal")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!UUID.test(params.canal)) return json(404, { ok: false });
        const token = request.headers.get("x-atd-token");
        if (!token) return json(401, { ok: false });
        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return json(400, { ok: false });
        }
        const { processarWebhookWhatsApp } = await import("@/lib/atendimento/whatsapp.server");
        const r = await processarWebhookWhatsApp(params.canal, token, payload);
        return json(r.status, r.corpo);
      },
    },
  },
});
