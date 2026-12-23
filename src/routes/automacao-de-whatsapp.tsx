import { createFileRoute } from "@tanstack/react-router";
import { Bell, Bot, FileCheck2, Inbox, MapPin, QrCode, Repeat, Send } from "lucide-react";

import { ServicePage, type CasoReal } from "@/components/site/service-page";
import {
  WHATSAPP_AUTOMACOES,
  WHATSAPP_CUIDADOS,
  WHATSAPP_FAQ,
  WHATSAPP_RESUMO,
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
  serviceLd,
} from "@/lib/seo";

const PATH = "/automacao-de-whatsapp";
const TITLE = "Automação de WhatsApp para empresas | AMT Sistemas";
const DESCRIPTION =
  "Automação de WhatsApp no número da sua empresa: assistente virtual, lembretes, cobrança com PIX, leitura de comprovantes e follow-up de leads. Atendemos todo o Brasil.";

const casos: CasoReal[] = [
  {
    nome: "Atendimento da AMT",
    segmento: "Assistente virtual e sequências",
    texto:
      "No nosso próprio número: o assistente responde quem chega do anúncio ou do site, registra a origem, acompanha o teste grátis com mensagens espaçadas e para quando a equipe assume.",
    logo: "/brand/amt-simbolo.webp",
  },
  {
    nome: "AMT Dojo Manager",
    segmento: "Cobranças e lembretes",
    texto:
      "Cada academia cobra pelo próprio WhatsApp: lembrete de vencimento e de atraso com PIX copia e cola, leitura do comprovante enviado pelo aluno e lembrete de aula.",
    logo: "/brand/logo-amt-dojo-manager-96.webp",
    logoLargo: true,
    href: "https://amtdojomanager.com.br/dojo",
  },
  {
    nome: "Kelly Fernandes Nutrição",
    segmento: "Consultório · Sistema de cliente",
    texto:
      "Lembretes de consulta e conversas com os pacientes pelo WhatsApp, direto do sistema do consultório.",
    logo: "/brand/logo-kelly-nutri-96.webp",
  },
  {
    nome: "Viva Rota dos Milagres",
    segmento: "App · Login e avisos",
    texto:
      "O código de acesso e os avisos do aplicativo chegam pelo WhatsApp, sem senha para decorar.",
    logo: "/viva-rota/icone-viva-rota-96.webp",
    href: "/viva-rota-dos-milagres",
  },
];

export const Route = createFileRoute("/automacao-de-whatsapp")({
  head: () => {
    const head = pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      imageAlt: "AMT Sistemas: automação de WhatsApp para empresas",
    });
    return {
      meta: [...head.meta, { name: "theme-color", content: "#0A2D5E" }],
      links: [...head.links, { rel: "icon", type: "image/png", href: "/brand/amt-icone.png" }],
      scripts: [
        jsonLd([
          organizationLd(),
          serviceLd({
            path: PATH,
            name: "Automação de WhatsApp",
            serviceType: "Automação de atendimento e mensagens pelo WhatsApp",
            description: WHATSAPP_RESUMO,
          }),
          {
            "@type": "WebPage",
            "@id": `${absoluteUrl(PATH)}#webpage`,
            url: absoluteUrl(PATH),
            name: TITLE,
            description: DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": WEBSITE_ID },
            about: { "@id": ORGANIZATION_ID },
            breadcrumb: { "@id": `${absoluteUrl(PATH)}#breadcrumb` },
          },
          breadcrumbLd(PATH, "Automação de WhatsApp"),
          faqLd(PATH, WHATSAPP_FAQ),
        ]),
      ],
    };
  },
  component: AutomacaoWhatsapp,
});

function AutomacaoWhatsapp() {
  return (
    <ServicePage
      path={PATH}
      selo="Automação de WhatsApp · todo o Brasil"
      titulo="Automação de WhatsApp que atende, lembra e cobra"
      destaque="no número da sua empresa."
      subtitulo="O WhatsApp da empresa trabalhando sozinho no que se repete: responder dúvidas, lembrar horários, cobrar com PIX, conferir comprovantes e acompanhar quem pediu orçamento. A equipe fica com as conversas que precisam de gente."
      recursosTitulo="O que dá para automatizar no seu WhatsApp."
      recursosDescricao="Cada automação é configurada para o seu atendimento, com os seus textos, e pode ser ligada ao seu sistema."
      recursos={WHATSAPP_AUTOMACOES}
      icones={[Bot, Bell, QrCode, FileCheck2, Repeat, MapPin, Inbox, Send]}
      cuidadosTitulo="Automação que ajuda o cliente, sem encher a caixa dele."
      cuidados={WHATSAPP_CUIDADOS}
      casos={casos}
      faq={WHATSAPP_FAQ}
      tipoProjeto="Automação de WhatsApp"
      contatoTitulo="Conte como é o atendimento da sua empresa hoje."
    />
  );
}
