// Termos e política do app Viva Rota dos Milagres (desenvolvido pela AMT Sistemas), publicados no site porque o
// Google (login) e as lojas pedem endereços públicos. O texto NÃO é editado aqui: vem de
// src/content/viva-rota-legal.json, gerado do app (repositório viva-rota-milagres, `npm run legal:export`).
// A página de apresentação do app é /viva-rota-dos-milagres (routes/viva-rota-dos-milagres.index.tsx, no sitemap);
// estas duas ficam fora do sitemap e do menu, com link no fim da apresentação.

import legal from "@/content/viva-rota-legal.json";
import { SiteShell } from "@/components/site/layout";
import { Container, Eyebrow } from "@/components/site/primitives";

export type VivaRotaLegalDoc = {
  title: string;
  updated: string;
  intro: string;
  sections: { title: string; paragraphs: string[] }[];
};

export const VIVA_ROTA = {
  name: "Viva Rota dos Milagres",
  contactEmail: legal.contactEmail as string | null,
  terms: legal.terms as VivaRotaLegalDoc,
  privacy: legal.privacy as VivaRotaLegalDoc,
};

/** Troca e-mails do texto por links. */
function withEmailLinks(text: string) {
  const parts = text.split(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={`mailto:${part}`}>
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export function VivaRotaLegalPage({ doc, eyebrow }: { doc: VivaRotaLegalDoc; eyebrow: string }) {
  return (
    <SiteShell>
      <section
        className="border-b border-[var(--border)]"
        style={{ background: "var(--section-alt)" }}
      >
        <Container className="max-w-3xl py-12 sm:py-16">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--brand-navy)] sm:text-4xl">
            {doc.title}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">Última atualização: {doc.updated}</p>
        </Container>
      </section>
      <Container className="max-w-3xl py-12 sm:py-16">
        <article className="legal">
          <p>{withEmailLinks(doc.intro)}</p>
          {doc.sections.map((section) => (
            <div key={section.title}>
              <h2 className="text-2xl font-semibold">{section.title}</h2>
              {section.paragraphs.map((p) => (
                <p key={p}>{withEmailLinks(p)}</p>
              ))}
            </div>
          ))}
        </article>
      </Container>
    </SiteShell>
  );
}
