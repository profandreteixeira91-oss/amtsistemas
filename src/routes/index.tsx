import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  MessageCircle,
  Monitor,
  Palette,
  Pause,
  Play,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Workflow,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { AtendeCardVisual } from "@/components/site/atende-visual";
import { ContactSection } from "@/components/site/contact-section";
import { SiteShell } from "@/components/site/layout";
import { CTA_LG, WHATSAPP_URL, openSiteChat } from "@/components/site/site-config";
import { Container, IconBadge, Reveal, Section, SectionHeader } from "@/components/site/primitives";
import { ETAPAS, HOME_FAQ, SERVICOS } from "@/lib/site-content";
import {
  ORGANIZATION_ID,
  SITE_DESCRIPTION,
  SITE_URL,
  WEBSITE_ID,
  absoluteUrl,
  faqLd,
  jsonLd,
  organizationLd,
  pageHead,
  websiteLd,
} from "@/lib/seo";

/** Print do sistema no topo: versões por largura de tela (até 1024 px de largura na página). */
const HERO_IMG = {
  src: "/optione/sistema-visao-geral-960.webp",
  srcSet:
    "/optione/sistema-visao-geral-640.webp 640w, /optione/sistema-visao-geral-960.webp 960w, /optione/sistema-visao-geral-1280.webp 1280w, /optione/sistema-visao-geral.webp 1600w",
  sizes: "(min-width: 1088px) 1024px, calc(100vw - 2.5rem)",
};

const TITLE = "AMT Sistemas | Sistemas White Label, sites e aplicativos sob medida";

export const Route = createFileRoute("/")({
  head: () => {
    const head = pageHead({
      title: TITLE,
      description: SITE_DESCRIPTION,
      path: "/",
      imageAlt: "AMT Sistemas e Soluções: sistemas White Label, sites e aplicativos sob medida",
    });
    return {
      meta: [...head.meta, { name: "theme-color", content: "#0A2D5E" }],
      links: [...head.links, { rel: "icon", type: "image/png", href: "/brand/amt-icone.png" }],
      scripts: [
        jsonLd([
          {
            ...organizationLd(),
            makesOffer: servicos.map((s) => ({
              "@type": "Offer",
              itemOffered: { "@type": "Service", name: s.titulo, description: s.texto },
            })),
            owns: sistemas
              .filter((s) => !s.cliente && !s.loja && s.url)
              .map((s) => ({
                "@type": "SoftwareApplication",
                name: s.nome,
                url: absoluteUrl(s.url!),
                description: s.descricao,
              })),
          },
          websiteLd(),
          {
            "@type": "WebPage",
            "@id": `${SITE_URL}/#webpage`,
            url: `${SITE_URL}/`,
            name: TITLE,
            description: SITE_DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": WEBSITE_ID },
            about: { "@id": ORGANIZATION_ID },
          },
          faqLd("/", faq),
        ]),
      ],
    };
  },
  component: AmtLanding,
});

/* -------------------- DADOS -------------------- */

// Textos dos serviços e do FAQ em src/lib/site-content.ts (também usados no llms.txt e no JSON-LD).
const SERVICO_ICONES: Icone[] = [Layers, Globe, Monitor, Smartphone, ShoppingCart, Workflow];
/** Serviços com página própria (link "Saiba mais" no card). */
const SERVICO_PAGINAS: Record<string, string> = {
  "Sistemas White Label": "/sistema-sob-medida",
  "Automações e IA": "/automacao-de-whatsapp",
};
const servicos = SERVICOS.map((s, i) => ({
  ...s,
  icon: SERVICO_ICONES[i] ?? Layers,
  pagina: SERVICO_PAGINAS[s.titulo],
}));
const faq = HOME_FAQ;

type Icone = React.ComponentType<{ className?: string }>;

const pilaresWhiteLabel: Array<{ icon: Icone; titulo: string; texto: string }> = [
  {
    icon: Palette,
    titulo: "Identidade da sua empresa",
    texto: "Nome, logotipo, cores e domínio próprios. Para o mercado, o sistema é seu.",
  },
  {
    icon: Layers,
    titulo: "Feito para o seu processo",
    texto: "Módulos, regras e permissões definidos a partir da sua operação.",
  },
  {
    icon: ShieldCheck,
    titulo: "Tecnologia por nossa conta",
    texto: "Desenvolvimento, hospedagem, atualizações e suporte ficam com a AMT.",
  },
];

type Sistema = {
  nome: string;
  segmento: string;
  descricao: string;
  /** O que o sistema faz, mostrado nos detalhes do card (passar o mouse ou tocar). */
  destaques: string[];
  logo: string;
  /** Logomarca horizontal (nome escrito): o selo do card fica largo em vez de quadrado. */
  logoLargo?: boolean;
  /** Print do sistema; sem print, `visual` desenha a ilustração. */
  screenshot?: string;
  screenshotSrcSet?: string;
  visual?: "atende";
  /** Sem url: projeto de cliente sem página pública (os detalhes não têm link). */
  url?: string;
  /** Texto do link nos detalhes. */
  cta?: string;
  /** Página deste site: o link abre na mesma aba, pelo roteador. */
  interno?: "/optione" | "/viva-rota-dos-milagres" | "/amt-assist";
  /** Sistema feito sob medida para um cliente (portfólio), não um produto da AMT. */
  cliente?: boolean;
  /** Loja virtual (não entra como software nos dados estruturados). */
  loja?: boolean;
  /** Etiqueta mostrada nos detalhes. */
  selo?: string;
};

const sistemas: Sistema[] = [
  {
    nome: "AMT OptiOne",
    segmento: "Óticas · Windows",
    descricao: "Vendas, receitas, laboratório, estoque e financeiro da ótica em um só sistema.",
    destaques: [
      "Vendas e PDV com receitas OD/OE",
      "Pedidos e acompanhamento do laboratório",
      "Estoque, compras e financeiro",
      "Documentos com a marca da ótica",
    ],
    logo: "/optione/icone-amt-optione-96.webp",
    screenshot: "/optione/sistema-visao-geral-960.webp",
    screenshotSrcSet:
      "/optione/sistema-visao-geral-640.webp 640w, /optione/sistema-visao-geral-960.webp 960w, /optione/sistema-visao-geral-1280.webp 1280w",
    url: "/optione",
    cta: "Conhecer o OptiOne",
    interno: "/optione",
    selo: "Teste grátis de 14 dias",
  },
  {
    nome: "AMT Dojo Manager",
    segmento: "Academias · Web e app",
    descricao: "Gestão de academias de artes marciais, com aplicativo para os alunos.",
    destaques: [
      "Alunos, planos, turmas e check-in",
      "Graduações, avaliações e certificados",
      "Financeiro, contratos e equipe",
      "Aplicativo do aluno com a marca da academia",
    ],
    logo: "/brand/logo-amt-dojo-manager-96.webp",
    logoLargo: true,
    screenshot: "/assets/screenshot-dojo-manager-painel.webp",
    screenshotSrcSet:
      "/assets/screenshot-dojo-manager-painel-640.webp 640w, /assets/screenshot-dojo-manager-painel.webp 1284w",
    url: "https://amtdojomanager.com.br/dojo",
    cta: "Conhecer o Dojo Manager",
  },
  {
    nome: "AMT Assist",
    segmento: "Chatbot de WhatsApp · Web",
    descricao:
      "Robô de atendimento para o WhatsApp da empresa, montado num fluxograma de arrastar e soltar.",
    destaques: [
      "Modelos para pousada, passeio, restaurante e comércio",
      "Foto, vídeo, PDF, localização e PIX no fluxo",
      "Caixa de conversas para a equipe assumir",
      "Horário de atendimento e simulador",
    ],
    logo: "/brand/logo-amt-assist-96.webp",
    visual: "atende",
    url: "/amt-assist",
    cta: "Conhecer o AMT Assist",
    interno: "/amt-assist",
    selo: "Teste grátis de 14 dias",
  },
  {
    nome: "Viva Rota dos Milagres",
    segmento: "Turismo e serviços · App",
    descricao:
      "App que conecta moradores e turistas da Rota dos Milagres (AL) a pousadas, restaurantes, passeios e prestadores de serviço.",
    destaques: [
      "Busca, mapa e contato direto pelo WhatsApp",
      "Tempo, marés e piscinas naturais da região",
      "Classificados, vagas de emprego e telefones úteis",
      "Em português, inglês e espanhol, instalável no celular",
    ],
    logo: "/viva-rota/icone-viva-rota-96.webp",
    screenshot: "/viva-rota/screenshot-viva-rota-app-1280.webp",
    screenshotSrcSet:
      "/viva-rota/screenshot-viva-rota-app-640.webp 640w, /viva-rota/screenshot-viva-rota-app-1280.webp 1280w",
    url: "/viva-rota-dos-milagres",
    cta: "Conhecer o Viva Rota",
    interno: "/viva-rota-dos-milagres",
    selo: "Grátis para moradores e turistas",
  },
  {
    nome: "AMT Fight Wear",
    segmento: "Loja virtual · Web",
    descricao:
      "Loja de kimonos, faixas e rashguards com fabricação própria e envio para todo o Brasil.",
    destaques: [
      "Catálogo com tamanhos, cores e faixas personalizadas",
      "Pagamento por PIX e cartão, com parcelamento",
      "Frete calculado na hora e acompanhamento do pedido",
      "Área do cliente, atacado e painel de pedidos",
    ],
    logo: "/brand/logo-amt-fightwear-96.webp",
    screenshot: "/assets/screenshot-amt-fightwear-loja-640.webp",
    screenshotSrcSet:
      "/assets/screenshot-amt-fightwear-loja-640.webp 640w, /assets/screenshot-amt-fightwear-loja-1280.webp 1280w",
    url: "https://amtfightwear.com.br/",
    cta: "Visitar a loja",
    loja: true,
    selo: "Loja virtual",
  },
  {
    nome: "Kelly Fernandes Nutrição",
    segmento: "Nutrição · Desktop",
    descricao:
      "Consultório de nutrição: pacientes, agenda, anamnese, avaliações, plano alimentar, financeiro e WhatsApp.",
    destaques: [
      "Agenda de consultas e cadastro de pacientes",
      "Anamnese, avaliações e plano alimentar",
      "Financeiro do consultório",
      "Lembretes e conversas pelo WhatsApp",
    ],
    logo: "/brand/logo-kelly-nutri-96.webp",
    screenshot: "/assets/screenshot-kelly-nutri-agenda-640.webp",
    screenshotSrcSet:
      "/assets/screenshot-kelly-nutri-agenda-640.webp 640w, /assets/screenshot-kelly-nutri-agenda-1280.webp 1280w",
    cliente: true,
    selo: "Sistema sob medida para cliente",
  },
];

const etapas = ETAPAS;

/* -------------------- PÁGINA -------------------- */

function AmtLanding() {
  return (
    <SiteShell>
      <Hero />
      <WhiteLabel />
      <Servicos />
      <Sistemas />
      <ComoTrabalhamos />
      <Faq />
      <ContactSection />
    </SiteShell>
  );
}

/* -------------------- HERO -------------------- */

function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-titulo">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, oklch(0.6 0.105 194 / 0.12), transparent 70%), linear-gradient(180deg, oklch(0.985 0.008 230), oklch(1 0 0) 70%)",
        }}
      />
      <Container className="relative pt-16 text-center sm:pt-24 lg:pt-28">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-navy)] shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-[var(--brand-teal)]" />
          Sistemas White Label sob medida
        </span>
        <h1
          id="hero-titulo"
          className="mx-auto mt-7 max-w-4xl text-[2.4rem] font-bold leading-[1.06] text-[var(--brand-navy)] sm:text-6xl sm:leading-[1.04] lg:text-[4.1rem]"
        >
          Tecnologia sob medida com a{" "}
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "var(--gradient-primary)" }}
          >
            marca da sua empresa.
          </span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
          Desenvolvemos sistemas White Label, sites, softwares e aplicativos. Você apresenta a
          solução com o seu nome; nós cuidamos de toda a tecnologia.
        </p>
        <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild className={`${CTA_LG} shadow-lg shadow-[oklch(0.31_0.09_259/0.22)]`}>
            <a href="#contato">
              Solicitar orçamento <ArrowRight />
            </a>
          </Button>
          <Button asChild variant="outline" className={`${CTA_LG} bg-white`}>
            <a href="#servicos">Conhecer os serviços</a>
          </Button>
        </div>
      </Container>

      <Container className="relative mt-14 sm:mt-20">
        <div className="relative mx-auto max-w-5xl">
          <div
            aria-hidden
            className="pointer-events-none absolute -inset-x-6 top-8 -bottom-6 rounded-[2rem] opacity-30 blur-3xl sm:-inset-x-16"
            style={{ background: "var(--gradient-primary)" }}
          />
          <figure className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-[var(--shadow-lift)] ring-1 ring-black/[0.03]">
            <div
              aria-hidden
              className="flex items-center gap-1.5 border-b border-[var(--border)] bg-[var(--section-alt)] px-4 py-2.5"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.82_0.02_250)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.82_0.02_250)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(0.82_0.02_250)]" />
            </div>
            <img
              src={HERO_IMG.src}
              srcSet={HERO_IMG.srcSet}
              sizes={HERO_IMG.sizes}
              alt="Tela de um sistema desenvolvido pela AMT Sistemas"
              width={1600}
              height={853}
              fetchPriority="high"
              className="block h-auto w-full"
            />
          </figure>
          {/* A imagem se dissolve no fundo: o topo da página fica leve. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -bottom-px h-1/3 bg-gradient-to-t from-white via-white/70 to-transparent"
          />
        </div>
      </Container>
    </section>
  );
}

/* -------------------- WHITE LABEL -------------------- */

function WhiteLabel() {
  return (
    <Section id="white-label" labelledBy="white-label-titulo" className="sm:py-28">
      <div className="grid gap-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-20">
        <Reveal>
          <SectionHeader
            id="white-label-titulo"
            eyebrow="White Label"
            title="Sua marca na frente. Nossa tecnologia por trás."
            description="Sistemas prontos obrigam a empresa a se adaptar ao software. Aqui é o contrário: o sistema nasce dos seus processos e chega aos seus clientes com o seu nome."
          />
          <ul className="mt-10 space-y-6">
            {pilaresWhiteLabel.map((p) => (
              <li key={p.titulo} className="flex gap-4">
                <IconBadge icon={p.icon} />
                <div>
                  <h3 className="font-semibold text-[var(--brand-navy)]">{p.titulo}</h3>
                  <p className="mt-1 text-[15px] leading-6 text-muted-foreground">{p.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={0.08}>
          <CamadasWhiteLabel />
        </Reveal>
      </div>
    </Section>
  );
}

function CamadasWhiteLabel() {
  const camadas = [
    { titulo: "Seus clientes", texto: "Usam a solução como sua" },
    { titulo: "Sua marca", texto: "Nome, logotipo, cores e domínio" },
    { titulo: "Tecnologia AMT", texto: "Desenvolvimento, hospedagem e suporte" },
  ];
  return (
    <div
      className="relative overflow-hidden rounded-3xl p-6 text-white shadow-[var(--shadow-lift)] sm:p-9"
      style={{ background: "var(--gradient-dark)" }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background:
            "radial-gradient(60% 50% at 100% 0%, oklch(0.6 0.105 194 / 0.45), transparent 70%)",
        }}
      />
      <ol className="relative space-y-3">
        {camadas.map((c, i) => (
          <li
            key={c.titulo}
            className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-4 ring-1 ${
              i === 1
                ? "bg-white text-[var(--brand-navy)] ring-white"
                : "bg-white/[0.06] ring-white/15"
            }`}
          >
            <div>
              <p className="font-display text-base font-semibold">{c.titulo}</p>
              <p
                className={`mt-0.5 text-sm ${i === 1 ? "text-muted-foreground" : "text-white/65"}`}
              >
                {c.texto}
              </p>
            </div>
            <span
              className={`font-display text-sm font-semibold tabular-nums ${i === 1 ? "text-[var(--brand-teal)]" : "text-white/40"}`}
            >
              0{3 - i}
            </span>
          </li>
        ))}
      </ol>
      <p className="relative mt-6 text-sm leading-6 text-white/70">
        Você vende e se relaciona com os clientes. A AMT mantém a tecnologia funcionando e
        evoluindo.
      </p>
    </div>
  );
}

/* -------------------- SERVIÇOS -------------------- */

function Servicos() {
  return (
    <Section id="servicos" tone="alt" labelledBy="servicos-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="servicos-titulo"
          align="center"
          eyebrow="Serviços"
          title="Tudo o que sua empresa precisa, desenvolvido sob medida."
          description="Do site ao aplicativo, com a mesma equipe do planejamento ao suporte."
        />
      </Reveal>

      <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {servicos.map((s, i) => {
          const destaque = i === 0;
          return (
            <Reveal key={s.titulo} as="li" delay={(i % 3) * 0.05} className="h-full">
              <article
                className={`h-full rounded-2xl p-7 transition-all duration-300 hover:-translate-y-0.5 sm:p-8 ${
                  destaque
                    ? "text-white shadow-[var(--shadow-lift)]"
                    : "border border-[var(--border)] bg-white shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-lift)]"
                }`}
                style={destaque ? { background: "var(--gradient-dark)" } : undefined}
              >
                <IconBadge icon={s.icon} dark={destaque} />
                <h3
                  className={`mt-6 text-lg font-semibold ${destaque ? "text-white" : "text-[var(--brand-navy)]"}`}
                >
                  {s.titulo}
                </h3>
                <p
                  className={`mt-2 text-[15px] leading-7 ${destaque ? "text-white/75" : "text-muted-foreground"}`}
                >
                  {s.texto}
                </p>
                {s.pagina && (
                  <a
                    href={s.pagina}
                    className={`mt-4 inline-flex items-center gap-1 text-sm font-semibold ${destaque ? "text-white hover:text-white/80" : "text-[var(--brand-navy)] hover:text-[var(--brand-teal)]"}`}
                  >
                    Saiba mais <ArrowRight className="h-4 w-4" />
                  </a>
                )}
              </article>
            </Reveal>
          );
        })}
      </ul>
    </Section>
  );
}

/* -------------------- SISTEMAS EM OPERAÇÃO -------------------- */

function Sistemas() {
  return (
    <Section id="sistemas" labelledBy="sistemas-titulo" className="overflow-hidden sm:py-28">
      {/* Âncora antiga, mantida para links já divulgados. */}
      <span id="solucoes" aria-hidden className="absolute -top-20" />
      <Reveal>
        <SectionHeader
          id="sistemas-titulo"
          eyebrow="Sistemas em operação"
          title="Produtos próprios e de clientes, usados todos os dias."
          description="A melhor referência do que podemos construir para você."
        />
      </Reveal>
      <CarrosselSistemas itens={sistemas} />
    </Section>
  );
}

/** Pixels por segundo da faixa andando sozinha. */
const VELOCIDADE = 36;

/**
 * Faixa horizontal que anda sozinha e devagar, em laço (a lista aparece duas vezes; a segunda cópia é só visual).
 * Para com o mouse ou o foco do teclado em cima, ao arrastar (volta sozinha depois), fora da tela, com a aba
 * escondida ou pelo botão de pausa. Quem pediu menos animação no sistema vê a faixa parada, com as setas.
 */
function CarrosselSistemas({ itens }: { itens: Sistema[] }) {
  const faixa = useRef<HTMLDivElement>(null);
  const primeira = useRef<HTMLUListElement>(null);
  const [pausado, setPausado] = useState(false);
  const [reduzido, setReduzido] = useState(false);
  const segurando = useRef({ hover: false, foco: false, toqueAte: 0, visivel: true });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const aplicar = () => setReduzido(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);

  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      segurando.current.visivel = e.isIntersecting;
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = faixa.current;
    const lista = primeira.current;
    if (!el || !lista || pausado || reduzido) return;
    let pos = el.scrollLeft;
    let antes = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const dt = Math.min(64, agora - antes) / 1000;
      antes = agora;
      const h = segurando.current;
      const parado = h.hover || h.foco || !h.visivel || document.hidden || Date.now() < h.toqueAte;
      if (parado) {
        pos = el.scrollLeft;
      } else {
        // Largura de uma volta: a primeira lista e o espaço até a segunda.
        const volta =
          lista.offsetWidth + parseFloat(getComputedStyle(lista.parentElement!).columnGap || "0");
        pos += VELOCIDADE * dt;
        if (pos >= volta) pos -= volta;
        el.scrollLeft = pos;
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [pausado, reduzido]);

  const segurarPorToque = () => {
    segurando.current.toqueAte = Date.now() + 4000;
  };

  const mover = (direcao: 1 | -1) => {
    const el = faixa.current;
    const card = el?.querySelector<HTMLElement>("[data-slide]");
    if (!el || !card) return;
    segurarPorToque();
    el.scrollBy({
      left: direcao * (card.offsetWidth + 20),
      behavior: reduzido ? "auto" : "smooth",
    });
  };

  const andando = !pausado && !reduzido;
  const botao =
    "inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--brand-navy)] shadow-sm transition-colors hover:bg-[var(--brand-teal-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-teal)]";

  return (
    <div
      className="mt-12"
      role="region"
      aria-roledescription="carrossel"
      aria-label="Sistemas desenvolvidos pela AMT"
    >
      <div className="mb-5 flex items-center justify-end gap-2">
        {!reduzido ? (
          <button
            type="button"
            className={botao}
            onClick={() => setPausado((p) => !p)}
            aria-label={andando ? "Pausar o carrossel" : "Continuar o carrossel"}
          >
            {andando ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
        ) : null}
        <button
          type="button"
          className={botao}
          onClick={() => mover(-1)}
          aria-label="Sistema anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          className={botao}
          onClick={() => mover(1)}
          aria-label="Próximo sistema"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div
        ref={faixa}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") segurando.current.hover = true;
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") segurando.current.hover = false;
        }}
        onPointerDown={segurarPorToque}
        onWheel={segurarPorToque}
        onTouchMove={segurarPorToque}
        onFocus={() => {
          segurando.current.foco = true;
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) segurando.current.foco = false;
        }}
        className="-mx-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(90deg,transparent,#000_2rem,#000_calc(100%-2rem),transparent)]"
      >
        <div className="flex w-max gap-5">
          <ul ref={primeira} className="flex gap-5">
            {itens.map((s) => (
              <li key={s.nome} data-slide>
                <SistemaSlide sistema={s} />
              </li>
            ))}
          </ul>
          {/* Cópia para o laço: só visual, fora do leitor de tela e do teclado. */}
          {!reduzido ? (
            <ul className="flex gap-5" aria-hidden inert>
              {itens.map((s) => (
                <li key={s.nome}>
                  <SistemaSlide sistema={s} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SistemaSlide({ sistema: s }: { sistema: Sistema }) {
  const linkClasse =
    "inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[oklch(0.38_0.09_259)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-teal)] focus-visible:ring-offset-2";
  return (
    <article className="flex h-full w-[18.5rem] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-[var(--shadow-card)] transition-shadow duration-300 hover:shadow-[var(--shadow-lift)] sm:w-[22rem]">
      <div className="relative aspect-[16/10] overflow-hidden border-b border-[var(--border)] bg-[var(--section-alt)]">
        {s.visual === "atende" ? (
          <AtendeCardVisual />
        ) : (
          <img
            src={s.screenshot}
            srcSet={s.screenshotSrcSet}
            sizes="(min-width: 640px) 352px, 296px"
            alt={`Tela do ${s.nome}`}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover object-left-top"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-white ${s.logoLargo ? "px-2" : "w-10"}`}
          >
            <img
              src={s.logo}
              alt=""
              className={s.logoLargo ? "h-6 w-auto object-contain" : "h-7 w-7 object-contain"}
              loading="lazy"
              draggable={false}
            />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-[var(--brand-navy)]">{s.nome}</h3>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-teal)]">
              {s.segmento}
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{s.descricao}</p>
        <ul className="mt-3 space-y-1.5">
          {s.destaques.slice(0, 3).map((d) => (
            <li key={d} className="flex gap-2 text-[13px] leading-5 text-foreground/80">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-teal)]" />
              {d}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5">
          {s.selo ? (
            <span className="rounded-full bg-[var(--brand-teal-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-navy)]">
              {s.selo}
            </span>
          ) : (
            <span />
          )}
          {s.url &&
            (s.interno ? (
              <Link to={s.interno} className={linkClasse}>
                {s.cta ?? "Conhecer"} <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className={linkClasse}
                aria-label={`${s.cta ?? "Conhecer"} (abre em nova aba)`}
              >
                {s.cta ?? "Conhecer"} <ArrowUpRight className="h-4 w-4" />
              </a>
            ))}
        </div>
      </div>
    </article>
  );
}

/* -------------------- COMO TRABALHAMOS -------------------- */

function ComoTrabalhamos() {
  return (
    <Section id="como-funciona" tone="alt" labelledBy="como-funciona-titulo" className="sm:py-28">
      <Reveal>
        <SectionHeader
          id="como-funciona-titulo"
          align="center"
          eyebrow="Como trabalhamos"
          title="Do primeiro contato ao sistema no ar."
        />
      </Reveal>
      <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {etapas.map((e, i) => (
          <Reveal key={e.titulo} as="li" delay={i * 0.05} className="h-full">
            <div className="h-full rounded-2xl border border-[var(--border)] bg-white p-7">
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
  );
}

/* -------------------- DÚVIDAS -------------------- */

function Faq() {
  return (
    <Section id="faq" labelledBy="faq-titulo" className="sm:py-28">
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
  );
}
