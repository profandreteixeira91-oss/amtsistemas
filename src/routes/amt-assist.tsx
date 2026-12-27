import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Clock,
  FlaskConical,
  Images,
  Inbox,
  LayoutTemplate,
  LogIn,
  MonitorSmartphone,
  QrCode,
  Rocket,
  Sailboat,
  Sparkles,
  Store,
  Tags,
  UserPlus,
  UtensilsCrossed,
  Workflow,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { AtendeIlustracao } from "@/components/site/atende-visual";
import { SiteShell } from "@/components/site/layout";
import { CTA_LG } from "@/components/site/site-config";
import {
  CheckList,
  Container,
  IconBadge,
  Reveal,
  Section,
  SectionHeader,
} from "@/components/site/primitives";
import {
  MESES_PAGOS_NO_ANUAL,
  PLANOS_ATD,
  TABELA_ATUAL,
  formatarReais,
  precoDoPlano,
} from "@/lib/atendimento/cobranca";
import {
  ATENDE_CUIDADOS,
  ATENDE_FAQ,
  ATENDE_RECURSOS,
  ATENDE_RESUMO,
  ATENDE_SEGMENTOS,
} from "@/lib/site-content";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  absoluteUrl,
  breadcrumbLd,
  faqLd,
  jsonLd,
  organizationLd,
  pageHead,
} from "@/lib/seo";

const PATH = "/amt-assist";
const URL = absoluteUrl(PATH);
const TITLE = "AMT Assist | Chatbot para WhatsApp com fluxograma — teste grátis por 14 dias";
const DESCRIPTION =
  "Robô de atendimento para o WhatsApp da sua empresa: monte as respostas num fluxograma de arrastar e soltar, mande fotos, PDF, localização e PIX, e passe para a equipe quando precisar. Teste grátis por 14 dias.";

type Icone = React.ComponentType<{ className?: string }>;

const RECURSO_ICONES: Icone[] = [
  Workflow,
  LayoutTemplate,
  Images,
  QrCode,
  Clock,
  Inbox,
  FlaskConical,
  Tags,
  MonitorSmartphone,
];
const SEGMENTO_ICONES: Icone[] = [BedDouble, Sailboat, UtensilsCrossed, Store];

const passos: Array<{ icon: Icone; titulo: string; texto: string }> = [
  {
    icon: UserPlus,
    titulo: "Crie a conta",
    texto: "Cadastre a empresa e o seu login. O teste de 14 dias começa na hora, sem cartão.",
  },
  {
    icon: LayoutTemplate,
    titulo: "Escolha um modelo",
    texto: "Parta do modelo do seu tipo de negócio e troque textos, preços, fotos e a chave PIX.",
  },
  {
    icon: QrCode,
    titulo: "Conecte o WhatsApp",
    texto:
      "Leia o QR Code com o celular da empresa, como no WhatsApp Web. O número continua o mesmo.",
  },
  {
    icon: Rocket,
    titulo: "Publique",
    texto: "Teste no simulador e publique. A partir daí, quem escrever é atendido na hora.",
  },
];

const essencial = PLANOS_ATD.find((p) => p.id === "essencial")!;

export const Route = createFileRoute("/amt-assist")({
  head: () => {
    const head = pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      imageAlt: "AMT Assist: chatbot para WhatsApp com fluxograma",
    });
    return {
      meta: [...head.meta, { name: "theme-color", content: "#0A2D5E" }],
      links: [
        ...head.links,
        { rel: "icon", type: "image/png", href: "/brand/assist-icone-32.png" },
        { rel: "apple-touch-icon", href: "/brand/assist-icone-180.png" },
      ],
      scripts: [
        jsonLd([
          organizationLd(),
          {
            "@type": "SoftwareApplication",
            "@id": `${URL}#software`,
            name: "AMT Assist",
            applicationCategory: "BusinessApplication",
            applicationSubCategory: "Chatbot de atendimento para WhatsApp",
            operatingSystem: "Web",
            inLanguage: "pt-BR",
            description: ATENDE_RESUMO,
            url: URL,
            featureList: ATENDE_RECURSOS.map((r) => `${r.titulo}: ${r.texto}`),
            publisher: { "@id": ORGANIZATION_ID },
            offers: [
              {
                "@type": "Offer",
                name: "Teste grátis de 14 dias",
                price: "0",
                priceCurrency: "BRL",
                url: absoluteUrl("/atendimento/cadastro"),
              },
              ...PLANOS_ATD.filter((p) => p.disponivel).map((p) => ({
                "@type": "Offer",
                name: `Plano ${p.nome}`,
                description: p.resumo,
                price: (precoDoPlano(TABELA_ATUAL, p.id, "mensal") / 100).toFixed(2),
                priceCurrency: "BRL",
                url: absoluteUrl("/atendimento/cadastro"),
                priceSpecification: {
                  "@type": "UnitPriceSpecification",
                  price: (precoDoPlano(TABELA_ATUAL, p.id, "mensal") / 100).toFixed(2),
                  priceCurrency: "BRL",
                  unitText: "mês",
                },
              })),
            ],
          },
          {
            "@type": "WebPage",
            "@id": `${URL}#webpage`,
            url: URL,
            name: TITLE,
            description: DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": WEBSITE_ID },
            about: { "@id": `${URL}#software` },
            breadcrumb: { "@id": `${URL}#breadcrumb` },
          },
          breadcrumbLd(PATH, "AMT Assist"),
          faqLd(PATH, ATENDE_FAQ),
        ]),
      ],
    };
  },
  component: AmtAtende,
});

function AmtAtende() {
  return (
    <SiteShell
      nav={[
        { label: "Para quem", href: "#para-quem" },
        { label: "Recursos", href: "#recursos" },
        { label: "Como funciona", href: "#como-funciona" },
        { label: "Planos", href: "#planos" },
        { label: "Dúvidas", href: "#faq" },
      ]}
    >
      <Hero />
      <Segmentos />
      <Recursos />
      <ComoFunciona />
      <Cuidados />
      <Planos />
      <Faq />
      <CtaFinal />
    </SiteShell>
  );
}

function BotoesTeste({ escuro = false }: { escuro?: boolean }) {
  return (
    <div className="flex flex-col justify-center gap-3 sm:flex-row">
      <Button
        asChild
        variant={escuro ? "secondary" : "default"}
        className={`${CTA_LG} ${escuro ? "" : "shadow-lg shadow-[oklch(0.31_0.09_259/0.22)]"}`}
      >
        <Link to="/atendimento/cadastro">
          Testar grátis por 14 dias <ArrowRight />
        </Link>
      </Button>
      <Button
        asChild
        variant="outline"
        className={`${CTA_LG} ${escuro ? "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white" : ""}`}
      >
        <Link to="/atendimento/entrar">
          <LogIn /> Já tenho conta
        </Link>
      </Button>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="atende-titulo">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, oklch(0.6 0.105 194 / 0.14), transparent 70%), linear-gradient(180deg, oklch(0.985 0.008 230), oklch(1 0 0) 70%)",
        }}
      />
      <Container className="relative pb-16 pt-16 sm:pb-24 sm:pt-24">
        <div className="text-center">
          <img
            src="/brand/assist-logo.svg"
            alt="AMT Assist"
            width={1000}
            height={490}
            className="mx-auto h-auto w-44 sm:w-52"
          />
          <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-navy)] shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-[var(--brand-teal)]" />
            Chatbot para WhatsApp
          </span>
          <h1
            id="atende-titulo"
            className="mx-auto mt-7 max-w-4xl text-[2.2rem] font-bold leading-[1.08] text-[var(--brand-navy)] sm:text-5xl sm:leading-[1.06] lg:text-[3.6rem]"
          >
            O WhatsApp da sua empresa respondendo na hora,{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "var(--gradient-primary)" }}
            >
              até de madrugada.
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            Monte o atendimento num fluxograma de arrastar e soltar: reservas, preços, cardápio,
            localização e PIX. Quando o cliente precisa de gente, a sua equipe assume a conversa.
          </p>
          <div className="mt-9">
            <BotoesTeste />
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted-foreground sm:text-sm">
            {["14 dias grátis", "Sem cartão", "Usa o seu número", "Sem fidelidade"].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-teal)]" />
                {item}
              </span>
            ))}
          </div>
        </div>
        <Reveal delay={0.12}>
          <AtendeIlustracao className="mx-auto mt-14 max-w-4xl" />
        </Reveal>
      </Container>
    </section>
  );
}

function Segmentos() {
  return (
    <Section id="para-quem" tone="alt" labelledBy="segmentos-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="segmentos-titulo"
          eyebrow="Para quem"
          title="Modelos prontos para o seu tipo de negócio."
          description="Escolha o modelo, troque os textos e os preços pelos seus e publique. Dá para mudar tudo depois."
        />
      </Reveal>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ATENDE_SEGMENTOS.map((s, i) => {
          const Icon = SEGMENTO_ICONES[i] ?? Store;
          return (
            <Reveal key={s.titulo} delay={i * 0.05} className="h-full">
              <div className="h-full rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[var(--shadow-card)]">
                <IconBadge icon={Icon} />
                <h3 className="mt-5 text-lg font-semibold text-[var(--brand-navy)]">{s.titulo}</h3>
                <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{s.texto}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

function Recursos() {
  return (
    <Section id="recursos" labelledBy="recursos-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="recursos-titulo"
          eyebrow="Recursos"
          title="Tudo para atender bem, sem ficar preso ao celular."
          description="O robô cuida do que se repete. A equipe fica com as conversas que precisam de uma pessoa."
        />
      </Reveal>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {ATENDE_RECURSOS.map((r, i) => {
          const Icon = RECURSO_ICONES[i] ?? Workflow;
          return (
            <Reveal key={r.titulo} delay={(i % 3) * 0.05} className="h-full">
              <div className="h-full rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[var(--shadow-card)]">
                <IconBadge icon={Icon} />
                <h3 className="mt-5 text-lg font-semibold text-[var(--brand-navy)]">{r.titulo}</h3>
                <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{r.texto}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

function ComoFunciona() {
  return (
    <Section id="como-funciona" tone="alt" labelledBy="passos-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="passos-titulo"
          eyebrow="Como funciona"
          title="Do cadastro ao primeiro cliente atendido no mesmo dia."
        />
      </Reveal>
      <ol className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {passos.map((p, i) => (
          <Reveal key={p.titulo} delay={i * 0.06} className="h-full">
            <li className="h-full rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[var(--shadow-card)]">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--brand-teal)]">
                Passo {i + 1}
              </span>
              <div className="mt-3 flex items-center gap-3">
                <IconBadge icon={p.icon} />
                <h3 className="text-lg font-semibold text-[var(--brand-navy)]">{p.titulo}</h3>
              </div>
              <p className="mt-3 text-[15px] leading-6 text-muted-foreground">{p.texto}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </Section>
  );
}

function Cuidados() {
  return (
    <Section tone="dark" labelledBy="cuidados-titulo" className="sm:py-28">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <Reveal>
          <SectionHeader
            id="cuidados-titulo"
            eyebrow="Sem surpresa"
            dark
            title="Um robô que ajuda o cliente, sem encher a caixa dele."
          />
        </Reveal>
        <Reveal delay={0.06}>
          <div className="rounded-2xl border border-white/15 bg-white/5 p-7 sm:p-8">
            <CheckList items={ATENDE_CUIDADOS} dark className="text-[15px] leading-7" />
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

function Planos() {
  const mensal = precoDoPlano(TABELA_ATUAL, "essencial", "mensal");
  const anual = precoDoPlano(TABELA_ATUAL, "essencial", "anual");
  const profissional = PLANOS_ATD.find((p) => p.id === "profissional");
  return (
    <Section id="planos" labelledBy="planos-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="planos-titulo"
          eyebrow="Planos"
          title="Comece grátis. Assine só se gostar."
          description="O teste de 14 dias tem todos os recursos e não pede cartão. Quem assina durante o teste não perde os dias que faltam."
        />
      </Reveal>
      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        <Reveal className="h-full">
          <div className="relative flex h-full flex-col rounded-2xl border-2 border-[var(--brand-teal)] bg-white p-7 shadow-[var(--shadow-lift)]">
            <span
              className="absolute -top-3 left-7 rounded-full px-3 py-1 text-xs font-semibold text-white"
              style={{ background: "var(--gradient-primary)" }}
            >
              Disponível
            </span>
            <h3 className="text-xl font-semibold text-[var(--brand-navy)]">{essencial.nome}</h3>
            <p className="mt-1 text-[15px] text-muted-foreground">{essencial.resumo}</p>
            <p className="mt-6">
              <span className="text-4xl font-bold tracking-tight text-[var(--brand-navy)]">
                {formatarReais(mensal)}
              </span>
              <span className="text-muted-foreground">/mês</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              ou {formatarReais(anual)} por ano ({12 - MESES_PAGOS_NO_ANUAL} meses grátis)
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-[15px]">
              {essencial.recursos.map((r) => (
                <li key={r} className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]" />
                  <span className="text-muted-foreground">{r}</span>
                </li>
              ))}
            </ul>
            <Button asChild className={`${CTA_LG} mt-7`}>
              <Link to="/atendimento/cadastro">
                Testar grátis por 14 dias <ArrowRight />
              </Link>
            </Button>
          </div>
        </Reveal>
        {profissional ? (
          <Reveal delay={0.06} className="h-full">
            <div className="flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--section-alt)] p-7">
              <h3 className="text-xl font-semibold text-[var(--brand-navy)]">
                {profissional.nome}
              </h3>
              <p className="mt-1 text-[15px] text-muted-foreground">{profissional.resumo}</p>
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-teal)]">
                Em breve
              </p>
              <ul className="mt-4 flex-1 space-y-2.5 text-[15px]">
                {profissional.recursos.map((r) => (
                  <li key={r} className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="text-muted-foreground">{r}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-7 text-sm text-muted-foreground">
                Quem assinar o Essencial poderá passar para o Profissional quando ele chegar.
              </p>
            </div>
          </Reveal>
        ) : null}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        Pagamento por PIX, cartão ou boleto, pelo Mercado Pago. Sem fidelidade: cancelando, o robô
        responde até o fim do período pago.
      </p>
    </Section>
  );
}

function Faq() {
  return (
    <Section id="faq" tone="alt" labelledBy="faq-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="faq-titulo"
          eyebrow="Dúvidas frequentes"
          title="Perguntas sobre o AMT Assist."
        />
      </Reveal>
      <Accordion type="single" collapsible className="mt-10 max-w-3xl">
        {ATENDE_FAQ.map((item) => (
          <AccordionItem key={item.q} value={item.q}>
            <AccordionTrigger className="text-left text-base font-semibold text-[var(--brand-navy)]">
              {item.q}
            </AccordionTrigger>
            <AccordionContent className="text-[15px] leading-7 text-muted-foreground">
              {item.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  );
}

function CtaFinal() {
  return (
    <Section tone="dark" labelledBy="cta-titulo">
      <div className="text-center">
        <h2
          id="cta-titulo"
          className="mx-auto max-w-2xl text-[1.7rem] font-bold leading-tight text-white sm:text-4xl"
        >
          Teste o AMT Assist no WhatsApp da sua empresa por 14 dias.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-white/75">
          Sem cartão. Os fluxos e as conversas ficam guardados quando você decidir assinar.
        </p>
        <div className="mt-8">
          <BotoesTeste escuro />
        </div>
      </div>
    </Section>
  );
}
