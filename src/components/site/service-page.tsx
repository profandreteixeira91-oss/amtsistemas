import { ArrowRight, ArrowUpRight, MessageCircle, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import type { Faq, ServicoItem } from "@/lib/site-content";
import { ETAPAS } from "@/lib/site-content";
import { ContactSection, type TIPOS_PROJETO } from "./contact-section";
import { SiteShell } from "./layout";
import { CheckList, Container, IconBadge, Reveal, Section, SectionHeader } from "./primitives";
import { CTA_LG, WHATSAPP_URL, openSiteChat } from "./site-config";

// Modelo das páginas de serviço do site (/sistema-sob-medida, /automacao-de-whatsapp): topo, sinais de que o
// serviço faz sentido, o que dá para fazer, cuidados, casos reais, como trabalhamos, dúvidas e o contato com o
// tipo de projeto já escolhido. Os textos vêm de src/lib/site-content.ts (também usados no llms.txt e no JSON-LD).

type Icone = React.ComponentType<{ className?: string }>;

export type CasoReal = {
  nome: string;
  segmento: string;
  texto: string;
  logo: string;
  /** Logomarca horizontal (nome escrito). */
  logoLargo?: boolean;
  href?: string;
};

export function ServicePage({
  path,
  selo,
  titulo,
  destaque,
  subtitulo,
  sinais,
  recursosTitulo,
  recursosDescricao,
  recursos,
  icones,
  cuidadosTitulo,
  cuidados,
  casos,
  faq,
  tipoProjeto,
  contatoTitulo,
}: {
  path: string;
  selo: string;
  titulo: string;
  /** Parte final do título, com o degradê da marca. */
  destaque: string;
  subtitulo: string;
  sinais?: { titulo: string; itens: string[] };
  recursosTitulo: string;
  recursosDescricao: string;
  recursos: ServicoItem[];
  icones: Icone[];
  cuidadosTitulo?: string;
  cuidados?: string[];
  casos: CasoReal[];
  faq: Faq[];
  tipoProjeto: (typeof TIPOS_PROJETO)[number];
  contatoTitulo: string;
}) {
  return (
    <SiteShell>
      <section className="relative overflow-hidden" aria-labelledby="servico-titulo">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 50% at 50% 0%, oklch(0.6 0.105 194 / 0.12), transparent 70%), linear-gradient(180deg, oklch(0.985 0.008 230), oklch(1 0 0) 70%)",
          }}
        />
        <Container className="relative pb-16 pt-16 text-center sm:pb-24 sm:pt-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-navy)] shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-[var(--brand-teal)]" />
            {selo}
          </span>
          <h1
            id="servico-titulo"
            className="mx-auto mt-7 max-w-4xl text-[2.2rem] font-bold leading-[1.08] text-[var(--brand-navy)] sm:text-5xl sm:leading-[1.06] lg:text-[3.6rem]"
          >
            {titulo}{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "var(--gradient-primary)" }}
            >
              {destaque}
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            {subtitulo}
          </p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild className={`${CTA_LG} shadow-lg shadow-[oklch(0.31_0.09_259/0.22)]`}>
              <a href="#contato">
                Solicitar orçamento <ArrowRight />
              </a>
            </Button>
            <Button asChild variant="outline" className={CTA_LG}>
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" onClick={openSiteChat}>
                <MessageCircle /> Falar pelo WhatsApp
              </a>
            </Button>
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Atendemos empresas de todo o Brasil, por videochamada e WhatsApp.
          </p>
        </Container>
      </section>

      {sinais && (
        <Section tone="alt" labelledBy="sinais-titulo">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
            <Reveal>
              <SectionHeader
                id="sinais-titulo"
                eyebrow="Quando vale a pena"
                title={sinais.titulo}
              />
            </Reveal>
            <Reveal delay={0.06}>
              <div className="rounded-2xl border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-card)] sm:p-8">
                <CheckList items={sinais.itens} className="text-[15px] leading-7" />
              </div>
            </Reveal>
          </div>
        </Section>
      )}

      <Section labelledBy="recursos-titulo" className="sm:py-28">
        <Reveal>
          <SectionHeader
            id="recursos-titulo"
            align="center"
            eyebrow="O que fazemos"
            title={recursosTitulo}
            description={recursosDescricao}
          />
        </Reveal>
        <ul className={cn("mt-14 grid gap-4 sm:grid-cols-2 lg:gap-5", colunas(recursos.length))}>
          {recursos.map((r, i) => (
            <Reveal key={r.titulo} as="li" delay={(i % 3) * 0.05} className="h-full">
              <article className="h-full rounded-2xl border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <IconBadge icon={icones[i % icones.length]} />
                <h3 className="mt-5 text-lg font-semibold text-[var(--brand-navy)]">{r.titulo}</h3>
                <p className="mt-2 text-[15px] leading-7 text-muted-foreground">{r.texto}</p>
              </article>
            </Reveal>
          ))}
        </ul>
      </Section>

      {cuidados && cuidadosTitulo && (
        <Section tone="dark" labelledBy="cuidados-titulo">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
            <Reveal>
              <SectionHeader
                dark
                id="cuidados-titulo"
                eyebrow="Sem perder o toque humano"
                title={cuidadosTitulo}
              />
            </Reveal>
            <Reveal delay={0.06}>
              <CheckList dark items={cuidados} className="text-[15px] leading-7" />
            </Reveal>
          </div>
        </Section>
      )}

      <Section tone="alt" labelledBy="casos-titulo" className="sm:py-28">
        <Reveal>
          <SectionHeader
            id="casos-titulo"
            align="center"
            eyebrow="Feito pela AMT"
            title="Funcionando todos os dias, em produtos nossos e de clientes."
          />
        </Reveal>
        <ul className={cn("mt-14 grid gap-4 sm:grid-cols-2 lg:gap-5", colunas(casos.length))}>
          {casos.map((c, i) => (
            <Reveal key={c.nome} as="li" delay={(i % 3) * 0.05} className="h-full">
              <CasoCard caso={c} />
            </Reveal>
          ))}
        </ul>
      </Section>

      <Section labelledBy="como-funciona-titulo" className="sm:py-28">
        <Reveal>
          <SectionHeader
            id="como-funciona-titulo"
            align="center"
            eyebrow="Como trabalhamos"
            title="Do primeiro contato ao sistema no ar."
          />
        </Reveal>
        <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {ETAPAS.map((e, i) => (
            <Reveal key={e.titulo} as="li" delay={i * 0.05} className="h-full">
              <div className="h-full rounded-2xl border border-[var(--border)] bg-[var(--section-alt)] p-7">
                <span className="font-display text-sm font-semibold tabular-nums text-[var(--brand-teal)]">
                  0{i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[var(--brand-navy)]">{e.titulo}</h3>
                <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{e.texto}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </Section>

      <Section id="faq" tone="alt" labelledBy="faq-titulo" className="sm:py-28">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <Reveal>
            <SectionHeader
              id="faq-titulo"
              eyebrow="Dúvidas frequentes"
              title="Antes de começar"
              description="Não encontrou a sua dúvida? Fale direto com a nossa equipe."
            />
            <Button asChild variant="outline" className={`${CTA_LG} mt-8`}>
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" onClick={openSiteChat}>
                <MessageCircle /> Perguntar pelo WhatsApp
              </a>
            </Button>
          </Reveal>
          <Reveal delay={0.06}>
            <Accordion type="single" collapsible className="w-full border-t border-[var(--border)]">
              {faq.map((f, i) => (
                <AccordionItem key={f.q} value={`item-${i}`} className="border-[var(--border)]">
                  <AccordionTrigger className="py-6 text-left text-base font-semibold text-[var(--brand-navy)] hover:no-underline sm:text-lg">
                    {f.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-6 text-[15px] leading-7 text-muted-foreground">
                    {f.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </Section>

      <ContactSection tipoInicial={tipoProjeto} origem={path} titulo={contatoTitulo} />
    </SiteShell>
  );
}

/** Colunas no computador sem deixar card sozinho na última linha (8 itens = 4 por linha, 4 itens = 2). */
function colunas(total: number): string {
  if (total % 3 === 0) return "lg:grid-cols-3";
  if (total === 4) return "lg:grid-cols-2";
  if (total % 4 === 0) return "lg:grid-cols-4";
  return "lg:grid-cols-3";
}

function CasoCard({ caso }: { caso: CasoReal }) {
  const externo = caso.href?.startsWith("http");
  const conteudo = (
    <>
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex h-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-white p-1.5",
            caso.logoLargo ? "w-24" : "w-12",
          )}
        >
          <img
            src={caso.logo}
            alt=""
            width={96}
            height={96}
            loading="lazy"
            className="max-h-full max-w-full object-contain"
          />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[var(--brand-navy)]">{caso.nome}</h3>
          <p className="text-xs font-medium text-[var(--brand-teal)]">{caso.segmento}</p>
        </div>
      </div>
      <p className="mt-4 text-[15px] leading-7 text-muted-foreground">{caso.texto}</p>
      {caso.href && (
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-navy)]">
          Ver o projeto <ArrowUpRight className="h-4 w-4" />
        </span>
      )}
    </>
  );
  const classe =
    "block h-full rounded-2xl border border-[var(--border)] bg-white p-7 shadow-[var(--shadow-card)]";
  if (!caso.href) return <article className={classe}>{conteudo}</article>;
  return (
    <a
      href={caso.href}
      {...(externo ? { target: "_blank", rel: "noopener" } : {})}
      className={cn(
        classe,
        "transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]",
      )}
    >
      {conteudo}
    </a>
  );
}
