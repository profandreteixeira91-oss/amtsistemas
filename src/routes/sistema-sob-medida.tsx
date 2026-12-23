import { createFileRoute } from "@tanstack/react-router";
import {
  BarChart3,
  Boxes,
  CalendarClock,
  FileText,
  MessageCircle,
  Plug,
  Receipt,
  ShoppingBag,
  Smartphone,
  Store,
  UserCog,
  Users,
} from "lucide-react";

import { ServicePage, type CasoReal } from "@/components/site/service-page";
import {
  SOB_MEDIDA_FAQ,
  SOB_MEDIDA_MODULOS,
  SOB_MEDIDA_RESUMO,
  SOB_MEDIDA_SINAIS,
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

const PATH = "/sistema-sob-medida";
const TITLE = "Sistema sob medida para empresas | AMT Sistemas";
const DESCRIPTION =
  "Sistema sob medida para a sua empresa: web, Windows e aplicativo, com cadastro, agenda, vendas, financeiro, estoque e WhatsApp integrado. Atendemos todo o Brasil.";

const casos: CasoReal[] = [
  {
    nome: "AMT Dojo Manager",
    segmento: "Academias · Web e app",
    texto:
      "Gestão completa de academias de artes marciais: alunos, turmas, check-in, graduações, financeiro, folha de pagamento e app do aluno com a marca da academia.",
    logo: "/brand/logo-amt-dojo-manager-96.webp",
    logoLargo: true,
    href: "https://amtdojomanager.com.br/dojo",
  },
  {
    nome: "AMT OptiOne",
    segmento: "Óticas · Windows",
    texto:
      "Programa para Windows com vendas, receitas OD/OE, laboratório, estoque e financeiro da ótica, com documentos em PDF com a marca dela.",
    logo: "/optione/icone-amt-optione-96.webp",
    href: "/optione",
  },
  {
    nome: "Kelly Fernandes Nutrição",
    segmento: "Nutrição · Sistema de cliente",
    texto:
      "Sistema do consultório: pacientes, agenda, anamnese, avaliações, plano alimentar, financeiro e lembretes pelo WhatsApp.",
    logo: "/brand/logo-kelly-nutri-96.webp",
  },
  {
    nome: "Viva Rota dos Milagres",
    segmento: "Turismo e serviços · App",
    texto:
      "Aplicativo que conecta moradores e turistas a negócios da região, com mapa, chat, classificados e assinatura dos anunciantes pelo Mercado Pago.",
    logo: "/viva-rota/icone-viva-rota-96.webp",
    href: "/viva-rota-dos-milagres",
  },
  {
    nome: "AMT Fight Wear",
    segmento: "Loja virtual · Web",
    texto:
      "Loja com fabricação própria: catálogo, PIX e cartão, frete calculado na hora, nota fiscal e painel de pedidos e produção.",
    logo: "/brand/logo-amt-fightwear-96.webp",
    href: "https://amtfightwear.com.br/",
  },
];

export const Route = createFileRoute("/sistema-sob-medida")({
  head: () => {
    const head = pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      imageAlt: "AMT Sistemas: sistema sob medida para empresas",
    });
    return {
      meta: [...head.meta, { name: "theme-color", content: "#0A2D5E" }],
      links: [...head.links, { rel: "icon", type: "image/png", href: "/brand/amt-icone.png" }],
      scripts: [
        jsonLd([
          organizationLd(),
          serviceLd({
            path: PATH,
            name: "Sistema sob medida",
            serviceType: "Desenvolvimento de software sob medida",
            description: SOB_MEDIDA_RESUMO,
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
          breadcrumbLd(PATH, "Sistema sob medida"),
          faqLd(PATH, SOB_MEDIDA_FAQ),
        ]),
      ],
    };
  },
  component: SistemaSobMedida,
});

function SistemaSobMedida() {
  return (
    <ServicePage
      path={PATH}
      selo="Sistema sob medida · todo o Brasil"
      titulo="Sistema sob medida, feito a partir"
      destaque="do jeito que a sua empresa trabalha."
      subtitulo="Em vez de adaptar a empresa a um programa pronto, construímos o sistema em cima dos seus processos: web, Windows ou aplicativo, com cadastro, agenda, vendas, financeiro e WhatsApp no mesmo lugar."
      sinais={{
        titulo: "Sinais de que a sua empresa precisa de um sistema próprio.",
        itens: SOB_MEDIDA_SINAIS,
      }}
      recursosTitulo="Os módulos que o seu negócio precisar, e só eles."
      recursosDescricao="Você escolhe o que entra no planejamento. Tudo fica ligado: o que a equipe registra num módulo aparece nos outros."
      recursos={SOB_MEDIDA_MODULOS}
      icones={[
        Users,
        CalendarClock,
        ShoppingBag,
        Receipt,
        Boxes,
        Smartphone,
        MessageCircle,
        Store,
        FileText,
        UserCog,
        BarChart3,
        Plug,
      ]}
      casos={casos}
      faq={SOB_MEDIDA_FAQ}
      tipoProjeto="Sistema sob medida"
      contatoTitulo="Conte como a sua empresa funciona hoje."
    />
  );
}
