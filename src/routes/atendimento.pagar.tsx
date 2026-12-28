// AMT Assist — página de pagamento da mensalidade: o checkout da AMT Pagamentos (pacote @amtsistemas/checkout) com o
// tema do Assist. O token do link é a única credencial (abre sem login, para pagar de qualquer aparelho); o núcleo só
// aceita esta origem. Quem libera o robô é o aviso assinado do núcleo, nunca esta página.
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { Checkout, type Tema } from "@amtsistemas/checkout/react";
import "@amtsistemas/checkout/estilo.css";
import { ATD_NOME, BotaoTema } from "@/components/atendimento/atd-ui";
import { useTemaAtd } from "@/components/atendimento/tema";

export const Route = createFileRoute("/atendimento/pagar")({
  validateSearch: z.object({ t: z.string().max(200).optional() }),
  head: () => ({
    meta: [
      { title: `Pagamento | ${ATD_NOME}` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Pagar,
});

// As cores saem dos tokens do Assist (styles.css), então seguem o tema claro ou escuro escolhido.
const TEMA_BASE: Tema = {
  primaria: "var(--primary)",
  sobrePrimaria: "var(--primary-foreground)",
  fundo: "var(--background)",
  superficie: "var(--card)",
  texto: "var(--foreground)",
  textoSuave: "var(--muted-foreground)",
  borda: "var(--border)",
  raio: "16px",
};

function Pagar() {
  const { t } = Route.useSearch();
  const { escuro } = useTemaAtd();
  const tema: Tema = {
    ...TEMA_BASE,
    modo: escuro ? "escuro" : "claro",
    destaque: escuro ? "var(--primary)" : "oklch(0.55 0.15 60)",
  };
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Link
          to="/atendimento/assinatura"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" /> Assinatura
        </Link>
        <BotaoTema />
      </header>
      <main className="flex flex-1 justify-center px-4 pb-10 sm:px-8">
        <div className="w-full max-w-md">
          {t ? (
            <Checkout
              token={t}
              // Só para testar com o núcleo local (modo simulado); sem ela, o núcleo de produção.
              base={import.meta.env.VITE_AMTPAG_URL || undefined}
              tema={tema}
              marca={{
                nome: ATD_NOME,
                logo: escuro
                  ? "/brand/assist-logo-horizontal-branco.svg"
                  : "/brand/assist-logo-horizontal.svg",
              }}
            />
          ) : (
            <div className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">
              Link de pagamento incompleto. Volte para a{" "}
              <Link to="/atendimento/assinatura" className="font-medium text-foreground underline">
                assinatura
              </Link>{" "}
              e toque em Pagar de novo.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
