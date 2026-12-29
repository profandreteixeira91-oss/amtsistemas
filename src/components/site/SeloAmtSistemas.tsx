import { cn } from "@/lib/utils";

// Selo "Desenvolvido pela AMT Sistemas" nos sistemas da AMT (divulgação orgânica). Cada lugar leva a própria UTM
// (utm_medium=selo), contada em /admin › Visitas: o link abre em outra aba, então a visita chega como entrada.

export type OrigemSelo = "assist-painel" | "assist-acesso" | "assist-pagamento";

export function linkSeloAmt(origem: OrigemSelo): string {
  return `https://amtsistemas.com.br/?utm_source=${origem}&utm_medium=selo&utm_campaign=feito-pela-amt`;
}

export function SeloAmtSistemas({
  origem,
  tom = "tema",
  className,
}: {
  origem: OrigemSelo;
  /** tema: segue os tokens do tema (claro/escuro); escuro: sobre fundo escuro fixo. */
  tom?: "tema" | "escuro";
  className?: string;
}) {
  return (
    <a
      href={linkSeloAmt(origem)}
      target="_blank"
      rel="noopener"
      title="AMT Sistemas: sites, sistemas e automações sob medida"
      className={cn(
        "inline-flex items-center gap-1 text-[11px] transition-colors",
        tom === "tema"
          ? "text-muted-foreground/80 hover:text-foreground"
          : "text-white/55 hover:text-white",
        className,
      )}
    >
      Desenvolvido pela <span className="font-semibold">AMT Sistemas</span>
    </a>
  );
}
