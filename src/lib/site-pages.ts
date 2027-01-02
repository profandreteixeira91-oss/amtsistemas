// Páginas do site amtsistemas.com.br contadas em /admin › Visitas (decisão do dono, 02/01/2027: o site inteiro, não
// só as páginas do Google), com o nome e a área de cada uma no relatório. Fonte única do contador (VisitTracker), do
// servidor (recordVisit) e do relatório (VisitsWorkspace).
//
// Fora da contagem: as áreas com login (Control Center, CRM, painel do AMT Assist), o portal do cliente (o endereço
// leva o código de acesso), o widget de suporte (abre dentro dos sites dos clientes, contaria as visitas deles) e as
// páginas de teste interno. Página pública nova entra em SITE_PAGES.

export type SiteArea =
  "site" | "assist" | "optione" | "viva-rota" | "landing" | "suporte" | "legal";

export const AREA_LABEL: Record<SiteArea, string> = {
  site: "Site AMT Sistemas",
  assist: "AMT Assist",
  optione: "AMT OptiOne",
  "viva-rota": "Viva Rota dos Milagres",
  landing: "Landing pages",
  suporte: "Suporte e e-mail",
  legal: "Termos e privacidade",
};

/** Ordem das áreas no relatório. */
export const AREAS: SiteArea[] = [
  "site",
  "assist",
  "optione",
  "viva-rota",
  "landing",
  "suporte",
  "legal",
];

export type SitePage = { path: string; name: string; area: SiteArea };

export const SITE_PAGES: SitePage[] = [
  { path: "/", name: "Página inicial", area: "site" },
  { path: "/sistema-sob-medida", name: "Sistema sob medida", area: "site" },
  { path: "/automacao-de-whatsapp", name: "Automação de WhatsApp", area: "site" },
  { path: "/amt-assist", name: "AMT Assist · apresentação", area: "assist" },
  { path: "/atendimento/cadastro", name: "AMT Assist · teste grátis (cadastro)", area: "assist" },
  { path: "/atendimento/entrar", name: "AMT Assist · entrar", area: "assist" },
  { path: "/optione", name: "AMT OptiOne · apresentação", area: "optione" },
  { path: "/optione/teste-gratis", name: "AMT OptiOne · teste grátis", area: "optione" },
  { path: "/optione/nova-chave", name: "AMT OptiOne · nova chave de acesso", area: "optione" },
  { path: "/viva-rota-dos-milagres", name: "Viva Rota · apresentação", area: "viva-rota" },
  { path: "/viva-rota-dos-milagres/termos", name: "Viva Rota · termos de uso", area: "viva-rota" },
  {
    path: "/viva-rota-dos-milagres/privacidade",
    name: "Viva Rota · privacidade",
    area: "viva-rota",
  },
  { path: "/suporte", name: "Suporte", area: "suporte" },
  { path: "/descadastro", name: "Descadastro de e-mail", area: "suporte" },
  { path: "/termos", name: "Termos de serviço", area: "legal" },
  { path: "/privacidade", name: "Política de privacidade", area: "legal" },
];

const LANDING_PREFIX = "/lp/";
const byPath = new Map(SITE_PAGES.map((page) => [page.path, page]));

/** Caminho limpo: sem busca, âncora nem barra no fim ("/optione/" -> "/optione"). */
export function cleanSitePath(raw: string): string {
  const path = raw.split(/[?#]/)[0].trim() || "/";
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

/** A página contada, ou null quando o caminho fica fora da contagem. */
export function sitePage(raw: string): SitePage | null {
  const path = cleanSitePath(raw);
  const page = byPath.get(path);
  if (page) return page;
  if (path.startsWith(LANDING_PREFIX)) {
    const slug = path.slice(LANDING_PREFIX.length);
    if (/^[a-z0-9][a-z0-9-]{0,80}$/i.test(slug))
      return { path, name: `Landing page · ${slug}`, area: "landing" };
  }
  return null;
}

/** Nome da página no relatório; caminho antigo, que saiu do catálogo, aparece como está. */
export function sitePageName(path: string): string {
  return sitePage(path)?.name ?? path;
}

export function sitePageArea(path: string): SiteArea | null {
  return sitePage(path)?.area ?? null;
}

/** Filtro de uma área para o banco: caminhos exatos e prefixos. */
export function areaFilter(area: SiteArea): { paths: string[]; prefixes: string[] } {
  return {
    paths: SITE_PAGES.filter((page) => page.area === area).map((page) => page.path),
    prefixes: area === "landing" ? [LANDING_PREFIX] : [],
  };
}
