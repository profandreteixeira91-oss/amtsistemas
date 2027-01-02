// Páginas do site do AMT Dojo Manager (amtdojomanager.com.br) no relatório de Visitas do Control Center, com o nome e a
// área de cada uma. Quem decide o que é contado é o próprio Dojo (isFunnelPath em src/lib/dojo/funnel.ts daquele
// repositório: sitemap + /dojo/auth); aqui só damos nome. Páginas por modalidade, guias e ferramentas têm o nome tirado
// do endereço, para uma página nova lá aparecer aqui sem mudar nada.

export type DojoArea =
  "site" | "cadastro" | "modalidades" | "guias" | "ferramentas" | "parceiros" | "legal";

export const DOJO_AREA_LABEL: Record<DojoArea, string> = {
  site: "Página inicial",
  cadastro: "Planos e cadastro",
  modalidades: "Páginas por modalidade",
  guias: "Guias",
  ferramentas: "Ferramentas grátis",
  parceiros: "Parceiros AMT",
  legal: "Termos e privacidade",
};

export const DOJO_AREAS: DojoArea[] = [
  "site",
  "cadastro",
  "modalidades",
  "guias",
  "ferramentas",
  "parceiros",
  "legal",
];

const EXACT: Record<string, { name: string; area: DojoArea }> = {
  "/dojo": { name: "Página inicial", area: "site" },
  "/dojo/demonstracao": { name: "Demonstração (fechada em 02/01/2027)", area: "site" },
  "/dojo/planos": { name: "Planos e preços", area: "cadastro" },
  "/dojo/auth": { name: "Cadastro e entrada", area: "cadastro" },
  "/dojo/parceiros": { name: "Parceiros AMT", area: "parceiros" },
  "/guias": { name: "Guias · todos", area: "guias" },
  "/dojo/termos": { name: "Termos de uso", area: "legal" },
  "/dojo/privacidade": { name: "Política de privacidade", area: "legal" },
};

const MODALITY_PREFIX = "/dojo/sistema-para-academia-de-";
const GUIDE_PREFIX = "/guias/";
const TOOL_PREFIX = "/ferramentas/";

const MODALITIES: Record<string, string> = {
  "artes-marciais": "artes marciais",
  "jiu-jitsu": "Jiu-Jitsu",
  judo: "Judô",
  karate: "Karatê",
  "muay-thai": "Muay Thai",
  taekwondo: "Taekwondo",
  boxe: "Boxe",
  kickboxing: "Kickboxing",
  capoeira: "Capoeira",
  mma: "MMA",
  "kung-fu": "Kung Fu",
  aikido: "Aikidô",
  krav: "Krav Maga",
  "krav-maga": "Krav Maga",
  wrestling: "Wrestling",
};

const TOOLS: Record<string, string> = {
  "calculadora-ticket-medio": "Calculadora de ticket médio",
  "cronometro-de-rounds": "Cronômetro de rounds",
  "gerador-de-chaves": "Gerador de chaves",
  "grade-de-horarios": "Grade de horários",
};

/** "cobrar-aluno-atrasado" -> "Cobrar aluno atrasado". */
function fromSlug(slug: string): string {
  const text = slug.replace(/-+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : slug;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,100}$/;

/** Nome e área de uma página do Dojo, ou null quando o endereço não é uma página conhecida. */
export function dojoPage(path: string): { path: string; name: string; area: DojoArea } | null {
  const exact = EXACT[path];
  if (exact) return { path, ...exact };
  const rest = (prefix: string) =>
    path.startsWith(prefix) && SLUG_RE.test(path.slice(prefix.length))
      ? path.slice(prefix.length)
      : null;
  const modality = rest(MODALITY_PREFIX);
  if (modality)
    return {
      path,
      name: `Sistema para academia de ${MODALITIES[modality] ?? fromSlug(modality)}`,
      area: "modalidades",
    };
  const guide = rest(GUIDE_PREFIX);
  if (guide) return { path, name: `Guia · ${fromSlug(guide)}`, area: "guias" };
  const tool = rest(TOOL_PREFIX);
  if (tool)
    return { path, name: `Ferramenta · ${TOOLS[tool] ?? fromSlug(tool)}`, area: "ferramentas" };
  return null;
}

export function dojoPageName(path: string): string {
  return dojoPage(path)?.name ?? path;
}

export function dojoPageArea(path: string): DojoArea | null {
  return dojoPage(path)?.area ?? null;
}

/** Filtro de uma área para o banco do Dojo: caminhos exatos e prefixos. */
export function dojoAreaFilter(area: DojoArea): { paths: string[]; prefixes: string[] } {
  const paths = Object.entries(EXACT)
    .filter(([, page]) => page.area === area)
    .map(([path]) => path);
  const prefixes =
    area === "modalidades"
      ? [MODALITY_PREFIX]
      : area === "guias"
        ? [GUIDE_PREFIX]
        : area === "ferramentas"
          ? [TOOL_PREFIX]
          : [];
  return { paths, prefixes };
}

const SOURCE_LABEL: Record<string, string> = {
  direto: "Direto",
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  bing: "Bing",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  b2bstack: "B2B Stack",
  email: "E-mail",
  tiktok: "TikTok",
  amtsistemas: "AMT Sistemas",
  "amtsistemas.com.br": "AMT Sistemas",
};

/** Nome da origem que o banco do Dojo devolve em minúsculas (dojo_funnel_source): "instagram" -> "Instagram". */
export function dojoSourceLabel(source: string): string {
  return SOURCE_LABEL[source] ?? source;
}
