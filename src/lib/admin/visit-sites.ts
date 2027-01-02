import {
  DOJO_AREAS,
  DOJO_AREA_LABEL,
  dojoAreaFilter,
  dojoPageArea,
  dojoPageName,
  dojoSourceLabel,
  type DojoArea,
} from "@/lib/dojo-pages";
import {
  AREAS,
  AREA_LABEL,
  areaFilter,
  sitePageArea,
  sitePageName,
  type SiteArea,
} from "@/lib/site-pages";

// Os sites do relatório de Visitas (/admin › Visitas): o da AMT Sistemas (banco deste projeto, função
// site_visits_report_v2) e o do AMT Dojo Manager (banco do Dojo, Edge Function platform-overview daquele projeto,
// ações visits_report e visits_recent). A tela é a mesma; muda o catálogo das páginas e de onde vêm os números.

export type VisitSiteId = "amtsistemas" | "dojo";

export type VisitSite = {
  id: VisitSiteId;
  label: string;
  domain: string;
  /** Como o visitante é contado, para o rodapé e a dica do indicador. */
  visitorRule: string;
  areas: Array<{ id: string; label: string }>;
  pageName: (path: string) => string;
  pageArea: (path: string) => string | null;
  areaLabel: (area: string) => string;
  areaFilter: (area: string) => { paths: string[]; prefixes: string[] };
  sourceLabel: (source: string) => string;
};

export const VISIT_SITES: Record<VisitSiteId, VisitSite> = {
  amtsistemas: {
    id: "amtsistemas",
    label: "AMT Sistemas",
    domain: "amtsistemas.com.br",
    visitorRule:
      "cada visitante vira um código que muda todo dia, então a mesma pessoa conta uma vez por dia",
    areas: AREAS.map((a) => ({ id: a, label: AREA_LABEL[a] })),
    pageName: sitePageName,
    pageArea: sitePageArea,
    areaLabel: (a) => AREA_LABEL[a as SiteArea] ?? a,
    areaFilter: (a) => areaFilter(a as SiteArea),
    sourceLabel: (s) => s,
  },
  dojo: {
    id: "dojo",
    label: "AMT Dojo Manager",
    domain: "amtdojomanager.com.br",
    visitorRule:
      "cada aba aberta do navegador conta como um visitante (a sessão some ao fechar a aba); quem tem sessão aberta no sistema (donos, equipe, alunos) não conta",
    areas: DOJO_AREAS.map((a) => ({ id: a, label: DOJO_AREA_LABEL[a] })),
    pageName: dojoPageName,
    pageArea: dojoPageArea,
    areaLabel: (a) => DOJO_AREA_LABEL[a as DojoArea] ?? a,
    areaFilter: (a) => dojoAreaFilter(a as DojoArea),
    sourceLabel: dojoSourceLabel,
  },
};

export const VISIT_SITE_IDS: VisitSiteId[] = ["amtsistemas", "dojo"];

/** Edge Function do Dojo que o Control Center já usa (Sistemas › Dojo Manager). */
export const DOJO_OVERVIEW_URL =
  "https://gudjmkiyprgwgxmzbgji.supabase.co/functions/v1/platform-overview";
