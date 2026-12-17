import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  BadgeCheck,
  Briefcase,
  CloudSun,
  Compass,
  Download,
  Gift,
  Languages,
  Map as MapIcon,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Store,
  Tag,
  WifiOff,
} from "lucide-react";
import type { ComponentType } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SiteShell } from "@/components/site/layout";
import { CheckList, IconBadge, Reveal, Section, SectionHeader } from "@/components/site/primitives";
import { ORGANIZATION_ID, absoluteUrl, faqLd, jsonLd, organizationLd, pageHead } from "@/lib/seo";

// Página de apresentação do app Viva Rota dos Milagres (desenvolvido pela AMT Sistemas). O app em si roda em
// vivarota.amtsistemas.com.br (versão para navegador, instalável; lojas depois) — repositório viva-rota-milagres.
// Planos e regras: os MESMOS de src/lib/plans.ts e dos termos do app; ao mudar lá, mudar aqui.

const APP_URL = "https://vivarota.amtsistemas.com.br";
const TITLE =
  "Viva Rota dos Milagres | Guia de São Miguel dos Milagres, Porto de Pedras e Passo de Camaragibe";
const DESCRIPTION =
  "Onde comer, onde ficar, passeios, quem presta serviço e vagas de emprego na Rota dos Milagres, com mapa, tempo, marés e contato direto pelo WhatsApp. Grátis para quem visita; para quem anuncia, 30 dias grátis.";
const PATH = "/viva-rota-dos-milagres";
const URL = absoluteUrl(PATH);

const PLANOS = [
  { nome: "1 anúncio", preco: "29,90", texto: "Um anúncio no ar" },
  { nome: "2 anúncios", preco: "49,90", texto: "Até dois anúncios no ar" },
  { nome: "5 anúncios", preco: "89,90", texto: "Até cinco anúncios no ar" },
];

type Item = { icon: ComponentType<{ className?: string }>; titulo: string; texto: string };

const PARA_QUEM_VISITA: Item[] = [
  {
    icon: Search,
    titulo: "Tudo da região num lugar",
    texto:
      "Restaurantes, pousadas, passeios e prestadores de serviço, por categoria e por cidade, com filtros.",
  },
  {
    icon: MapIcon,
    titulo: "Mapa e “Como chegar”",
    texto: "Anúncios e pontos turísticos no mapa, “Perto de mim” e o caminho até cada lugar.",
  },
  {
    icon: Compass,
    titulo: "Meu dia",
    texto:
      "Monte o roteiro do dia com os lugares que quer visitar. A lista fica só no seu celular.",
  },
  {
    icon: CloudSun,
    titulo: "Tempo e marés",
    texto:
      "Previsão do tempo e a tábua de marés oficial da Marinha, para planejar praia e piscinas naturais.",
  },
  {
    icon: Star,
    titulo: "Avaliações e mensagens",
    texto:
      "Notas de 1 a 5 estrelas de quem foi e conversa direto com o anunciante, pelo app ou pelo WhatsApp.",
  },
  {
    icon: Tag,
    titulo: "Classificados grátis",
    texto:
      "Moradores e comerciantes anunciam itens para vender, imóveis para alugar ou coisas para doar.",
  },
  {
    icon: Phone,
    titulo: "Telefones úteis",
    texto: "Emergência e serviços públicos da região, só de fonte oficial.",
  },
  {
    icon: WifiOff,
    titulo: "Funciona com sinal fraco",
    texto: "O app guarda uma cópia dos anúncios para você consultar mesmo quando a internet falha.",
  },
  {
    icon: Languages,
    titulo: "Português, inglês e espanhol",
    texto: "Para o turista de fora encontrar o que precisa no próprio idioma.",
  },
];

const PARA_QUEM_ANUNCIA = [
  "Cadastro pelo próprio app, sem esperar aprovação: completou o anúncio, publicou.",
  "Perfil com fotos, logo, horário, ponto no mapa e catálogo: cardápio, acomodações, roteiros ou serviços.",
  "O cliente fala direto com você: WhatsApp, ligação ou mensagens no app.",
  "Sem comissão sobre os seus negócios, e sem destaque pago: a ordem dos resultados nunca depende de pagamento.",
  "“Seus números”: quantas pessoas abriram o anúncio e tocaram em WhatsApp, ligar ou “Como chegar”.",
  "Empresa com CNPJ ativo ganha o selo “Empresa com CNPJ”, conferido na Receita Federal.",
  "Indique e ganhe: cada comerciante que você indicar e assinar vale 1 mês grátis do seu plano.",
];

const EMPREGO_PROCURA = [
  "Vagas de pousadas, restaurantes, comércio, casas e obras da região, por cidade e por área.",
  "Salário, tipo de contrato e o que a vaga pede, antes de você chamar.",
  "Candidatura direto pelo WhatsApp de quem publicou: sem cadastro de currículo e sem intermediário.",
  "Não precisa de conta para ver as vagas, em português, inglês ou espanhol.",
];

const EMPREGO_CONTRATA = [
  "Grátis: qualquer conta com cadastro completo e celular confirmado publica.",
  "Cada vaga fica 30 dias no ar e pode ser renovada; preencheu, marque como preenchida.",
  "Até 5 vagas no ar ao mesmo tempo por conta.",
  "Os interessados chamam no WhatsApp confirmado da sua conta.",
];

const PASSOS: Item[] = [
  {
    icon: Smartphone,
    titulo: "Entre com o celular",
    texto: "Sem senha: você recebe um código de 6 dígitos no WhatsApp.",
  },
  {
    icon: Store,
    titulo: "Monte o anúncio",
    texto:
      "Fotos, descrição, horário e mapa. Para publicar, informe o seu CPF ou o CNPJ da empresa.",
  },
  {
    icon: BadgeCheck,
    titulo: "Publique e teste grátis",
    texto:
      "30 dias grátis a partir da primeira publicação. Depois, escolha o plano e pague por PIX ou cartão.",
  },
];

const FAQ = [
  {
    q: "Quem visita a região paga alguma coisa?",
    a: "Não. Turistas e moradores usam o app de graça e nem precisam de conta para navegar. A conta serve para avaliar, conversar com anunciantes, anunciar nos classificados, publicar vagas de emprego e guardar favoritos.",
  },
  {
    q: "O app faz reservas ou recebe pagamentos?",
    a: "Não. O Viva Rota dos Milagres só conecta: preço, reserva e pagamento são combinados direto entre o cliente e quem oferece o serviço.",
  },
  {
    q: "Quais cidades aparecem no app?",
    a: "São Miguel dos Milagres, Porto de Pedras e Passo de Camaragibe, na Rota dos Milagres, em Alagoas.",
  },
  {
    q: "Como instalo o app?",
    a: "Abra vivarota.amtsistemas.com.br no celular. No Android, toque em “Instalar o app” (aba Conta) ou no menu do Chrome. No iPhone, no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. As versões da App Store e do Google Play vêm depois.",
  },
  {
    q: "Quanto custa anunciar?",
    a: "Os primeiros 30 dias são grátis, uma vez por celular e por CPF ou CNPJ. Depois, R$ 29,90 por mês (1 anúncio), R$ 49,90 (2 anúncios) ou R$ 89,90 (até 5 anúncios).",
  },
  {
    q: "Como pago a assinatura?",
    a: "Pelo Mercado Pago, dentro do app: PIX a cada mês (o código chega 3 dias antes do vencimento, no app e no WhatsApp) ou cartão de crédito com cobrança automática. Você troca de plano ou cancela pela tela de planos, e o cancelamento vale até o fim do mês já pago.",
  },
  {
    q: "E se eu atrasar o pagamento?",
    a: "Os anúncios continuam no ar por mais 5 dias. Depois ficam ocultos até o pagamento, mas nunca são apagados: pagou, voltam ao ar.",
  },
  {
    q: "Como funciona o Indique e ganhe?",
    a: "Quem anuncia tem um link e um código de indicação no app. Quando o comerciante indicado paga a primeira mensalidade, você ganha 1 mês grátis do seu plano, sem limite de indicações. No PIX, o mês grátis vale no lugar do próximo PIX; no cartão, a próxima cobrança é devolvida automaticamente. Quem foi indicado tem os mesmos 30 dias grátis de todo mundo.",
  },
  {
    q: "Publicar uma vaga de emprego custa alguma coisa?",
    a: "Não. As vagas são grátis e não dependem de plano: cada uma fica 30 dias no ar e pode ser renovada, até 5 no ar por conta. A pessoa interessada chama pelo WhatsApp de quem publicou.",
  },
  {
    q: "Como o app protege quem procura emprego?",
    a: "Só publica quem tem cadastro completo e celular confirmado. Vaga que cobra do candidato (taxa de inscrição, curso, uniforme, kit ou pagamento antecipado) é recusada na hora, e textos suspeitos vão para a moderação. Toda vaga lembra: nunca pague para conseguir um emprego. Viu algo estranho? Toque em Denunciar.",
  },
];

export const Route = createFileRoute("/viva-rota-dos-milagres/")({
  head: () => {
    const head = pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      image: "/viva-rota/og-viva-rota.jpg",
      imageAlt: "Logo do app Viva Rota dos Milagres",
    });
    return {
      meta: head.meta,
      links: [...head.links, { rel: "icon", href: "/viva-rota/icone-viva-rota.png" }],
      scripts: [
        jsonLd([
          organizationLd(),
          {
            "@type": "MobileApplication",
            "@id": `${URL}#app`,
            name: "Viva Rota dos Milagres",
            applicationCategory: "TravelApplication",
            operatingSystem: "Android, iOS, navegador",
            inLanguage: ["pt-BR", "en", "es"],
            description: DESCRIPTION,
            url: URL,
            installUrl: APP_URL,
            image: absoluteUrl("/viva-rota/og-viva-rota.jpg"),
            publisher: { "@id": ORGANIZATION_ID },
            offers: [
              {
                "@type": "Offer",
                name: "Uso por turistas e moradores",
                price: "0",
                priceCurrency: "BRL",
              },
              ...PLANOS.map((p) => ({
                "@type": "Offer",
                name: `Plano do anunciante: ${p.nome}`,
                price: p.preco.replace(",", "."),
                priceCurrency: "BRL",
                priceSpecification: {
                  "@type": "UnitPriceSpecification",
                  price: p.preco.replace(",", "."),
                  priceCurrency: "BRL",
                  unitText: "mês",
                },
              })),
            ],
          },
          faqLd(PATH, FAQ),
        ]),
      ],
    };
  },
  component: VivaRotaLanding,
});

function VivaRotaLanding() {
  return (
    <SiteShell>
      <Hero />
      <ParaQuemVisita />
      <Empregos />
      <ParaQuemAnuncia />
      <Planos />
      <Faq />
      <CtaFinal />
    </SiteShell>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden" style={{ background: "#E3F4FE" }}>
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:px-8">
        <div>
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#0098B6]">
            <span aria-hidden className="h-px w-6 bg-[#0098B6]" />
            App da Rota dos Milagres · Alagoas
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight text-[#023A63] sm:text-5xl">
            Descubra. Explore. Viva!
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-[#023A63]/80">
            O guia de São Miguel dos Milagres, Porto de Pedras e Passo de Camaragibe: onde comer,
            onde ficar, passeios e quem presta serviço na região, com mapa, tempo, marés e contato
            direto com cada lugar.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="bg-[#023A63] text-white hover:bg-[#012A49]">
              <a href={APP_URL}>
                Abrir o app <ArrowRight className="ml-2 h-4 w-4" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-[#023A63] text-[#023A63]">
              <a href={`${APP_URL}/anunciante`}>Anunciar o meu negócio</a>
            </Button>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-[#023A63]/70">
            <Download className="h-4 w-4" aria-hidden />
            Grátis para quem visita. Funciona no navegador e instala no celular; lojas em breve.
          </p>
        </div>
        <div className="flex justify-center">
          <img
            src="/viva-rota/logo-viva-rota.webp"
            alt="Viva Rota dos Milagres"
            width={480}
            height={505}
            className="h-auto w-64 sm:w-80"
          />
        </div>
      </div>
    </section>
  );
}

function ParaQuemVisita() {
  return (
    <Section id="visitantes" labelledBy="visitantes-titulo">
      <SectionHeader
        id="visitantes-titulo"
        eyebrow="Para quem visita e para quem mora"
        title="Tudo o que a Rota dos Milagres tem, no bolso"
        description="Sem cadastro para navegar e sem propaganda de quem paga mais: só os lugares e serviços da região."
      />
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {PARA_QUEM_VISITA.map((item, i) => (
          <Reveal key={item.titulo} delay={i * 0.04}>
            <Card className="h-full">
              <CardContent className="space-y-3 p-6">
                <IconBadge icon={item.icon} />
                <h3 className="text-lg font-semibold">{item.titulo}</h3>
                <p className="text-muted-foreground">{item.texto}</p>
              </CardContent>
            </Card>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function Empregos() {
  return (
    <Section id="empregos" tone="alt" labelledBy="empregos-titulo">
      <SectionHeader
        id="empregos-titulo"
        eyebrow="Novo · Empregos"
        title="Vagas de emprego da Rota dos Milagres, grátis"
        description="Quem precisa contratar publica a vaga de graça; quem procura trabalho vê as vagas da região e chama direto no WhatsApp."
      />
      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <Reveal>
          <Card className="h-full">
            <CardContent className="space-y-4 p-6">
              <IconBadge icon={Search} />
              <h3 className="text-lg font-semibold">Para quem procura trabalho</h3>
              <CheckList items={EMPREGO_PROCURA} />
            </CardContent>
          </Card>
        </Reveal>
        <Reveal delay={0.06}>
          <Card className="h-full">
            <CardContent className="space-y-4 p-6">
              <IconBadge icon={Briefcase} />
              <h3 className="text-lg font-semibold">Para quem contrata</h3>
              <CheckList items={EMPREGO_CONTRATA} />
            </CardContent>
          </Card>
        </Reveal>
      </div>
      <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Vaga que cobra do candidato é recusada na hora e textos suspeitos vão para a moderação.
          Nunca pague para conseguir um emprego.
        </span>
      </p>
      <div className="mt-8">
        <Button asChild size="lg">
          <a href={APP_URL}>
            Ver as vagas no app <ArrowRight className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </div>
    </Section>
  );
}

function ParaQuemAnuncia() {
  return (
    <Section id="anunciantes" labelledBy="anunciantes-titulo">
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <SectionHeader
            id="anunciantes-titulo"
            eyebrow="Para quem anuncia"
            title="Seu negócio na frente de quem está na região"
            description="Pousadas, restaurantes, agências de passeio, lojas e prestadores de serviço de São Miguel dos Milagres, Porto de Pedras e Passo de Camaragibe."
          />
          <CheckList className="mt-8" items={PARA_QUEM_ANUNCIA} />
        </div>
        <div className="space-y-5">
          <h3 className="text-xl font-semibold">Como começar</h3>
          {PASSOS.map((p, i) => (
            <Reveal key={p.titulo} delay={i * 0.06}>
              <Card>
                <CardContent className="flex gap-4 p-5">
                  <IconBadge icon={p.icon} />
                  <div>
                    <p className="font-semibold">
                      {i + 1}. {p.titulo}
                    </p>
                    <p className="mt-1 text-muted-foreground">{p.texto}</p>
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          ))}
          <div className="flex flex-wrap gap-3 pt-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <MessageCircle className="h-4 w-4" aria-hidden /> Contato direto, sem intermediário
            </span>
            <span className="inline-flex items-center gap-2">
              <BarChart3 className="h-4 w-4" aria-hidden /> Números do seu anúncio
            </span>
          </div>
        </div>
      </div>
    </Section>
  );
}

function Planos() {
  return (
    <Section id="planos" tone="alt" labelledBy="planos-titulo">
      <SectionHeader
        id="planos-titulo"
        eyebrow="Planos para anunciantes"
        title="30 dias grátis, depois a partir de R$ 29,90 por mês"
        description="A assinatura é da conta e vale para quantos anúncios o plano cobre. Pagamento pelo Mercado Pago: PIX todo mês ou cartão com cobrança automática. Cancele quando quiser."
        align="center"
      />
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {PLANOS.map((p) => (
          <Card key={p.nome} className="h-full">
            <CardContent className="flex h-full flex-col gap-3 p-6 text-center">
              <h3 className="text-lg font-semibold">{p.nome}</h3>
              <p>
                <span className="text-3xl font-extrabold text-[var(--brand-navy)]">
                  R$ {p.preco}
                </span>
                <span className="text-muted-foreground"> /mês</span>
              </p>
              <p className="text-muted-foreground">{p.texto}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground">
        Os 30 dias grátis contam a partir da primeira publicação, uma vez por celular e por CPF ou
        CNPJ, sem limite de anúncios. Sem plano, os anúncios ficam ocultos, nunca apagados. Sem
        comissão. Vagas de emprego e classificados são grátis e não entram no plano.
      </p>
      <Card className="mx-auto mt-8 max-w-2xl">
        <CardContent className="flex gap-4 p-5">
          <IconBadge icon={Gift} />
          <div>
            <p className="font-semibold">Indique e ganhe</p>
            <p className="mt-1 text-muted-foreground">
              Indique outro comerciante pelo seu link do app. Quando ele pagar a primeira
              mensalidade, você ganha 1 mês grátis do seu plano, sem limite de indicações.
            </p>
          </div>
        </CardContent>
      </Card>
      <div className="mt-8 flex justify-center">
        <Button asChild size="lg">
          <a href={`${APP_URL}/anunciante`}>
            Começar o teste grátis <ArrowRight className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </div>
    </Section>
  );
}

function Faq() {
  return (
    <Section id="faq" labelledBy="faq-titulo">
      <SectionHeader
        id="faq-titulo"
        eyebrow="Dúvidas"
        title="Perguntas frequentes"
        align="center"
      />
      <Accordion type="single" collapsible className="mx-auto mt-10 max-w-3xl">
        {FAQ.map((item) => (
          <AccordionItem key={item.q} value={item.q}>
            <AccordionTrigger className="text-left">{item.q}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{item.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        <a className="underline" href="/viva-rota-dos-milagres/termos">
          Termos de uso
        </a>{" "}
        ·{" "}
        <a className="underline" href="/viva-rota-dos-milagres/privacidade">
          Política de privacidade
        </a>
      </p>
    </Section>
  );
}

function CtaFinal() {
  return (
    <Section tone="dark">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold text-white sm:text-4xl">Vai para a Rota dos Milagres?</h2>
        <p className="mt-4 text-lg text-white/75">
          Abra o app no celular e salve os lugares que quer conhecer. Tem um negócio na região?
          Anuncie com 30 dias grátis.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="bg-white text-[#023A63] hover:bg-white/90">
            <a href={APP_URL}>Abrir o app</a>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="border-white/60 bg-transparent text-white hover:bg-white/10"
          >
            <a href={`${APP_URL}/anunciante`}>Anunciar o meu negócio</a>
          </Button>
        </div>
      </div>
    </Section>
  );
}
