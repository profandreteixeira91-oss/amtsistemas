// Leitor de código de barras (teste em /leitor-codigo-barras): validação do código e busca do produto nas bases
// abertas e gratuitas da família Open Food Facts (licença ODbL, sem chave e com CORS liberado). A consulta sai do
// navegador de quem usa; nada é gravado no nosso servidor.

export type ProductSource = "food" | "beauty" | "petfood" | "product";

const SOURCES: Record<ProductSource, { host: string; label: string }> = {
  food: { host: "world.openfoodfacts.org", label: "Open Food Facts" },
  beauty: { host: "world.openbeautyfacts.org", label: "Open Beauty Facts" },
  petfood: { host: "world.openpetfoodfacts.org", label: "Open Pet Food Facts" },
  product: { host: "world.openproductsfacts.org", label: "Open Products Facts" },
};

export type ProductInfo = {
  code: string;
  name: string | null;
  brand: string | null;
  quantity: string | null;
  categories: string[];
  imageUrl: string | null;
  nutriScore: string | null;
  sourceLabel: string;
  sourceUrl: string;
};

export type LookupResult =
  | { status: "found"; product: ProductInfo }
  | { status: "not_found"; code: string; addUrl: string }
  | { status: "error"; code: string; message: string };

/** Só dígitos. */
export function cleanCode(raw: string): string {
  return raw.replace(/\D/g, "");
}

/** Dígito verificador GS1 (EAN-8, UPC-A, EAN-13, GTIN-14). */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Onde o código foi registrado, pelo prefixo GS1 (só os mais comuns por aqui). 789 e 790 = Brasil. */
const GS1_PREFIXES: Array<[number, number, string]> = [
  [0, 139, "Estados Unidos / Canadá"],
  [300, 379, "França"],
  [400, 440, "Alemanha"],
  [560, 560, "Portugal"],
  [690, 699, "China"],
  [750, 750, "México"],
  [773, 773, "Uruguai"],
  [778, 779, "Argentina"],
  [780, 780, "Chile"],
  [784, 784, "Paraguai"],
  [789, 790, "Brasil"],
  [800, 839, "Itália"],
  [840, 849, "Espanha"],
];

export function gs1Country(code: string): string | null {
  const c = code.length === 12 ? `0${code}` : code;
  if (c.length !== 13) return null;
  const p = Number(c.slice(0, 3));
  return GS1_PREFIXES.find(([from, to]) => p >= from && p <= to)?.[2] ?? null;
}

const FIELDS =
  "code,product_name,product_name_pt,product_name_en,product_name_es,generic_name_pt,brands,quantity,image_front_small_url,image_front_url,categories_tags_pt,categories,nutriscore_grade";

type ApiProduct = {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  product_name_en?: string;
  product_name_es?: string;
  generic_name_pt?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  image_front_url?: string;
  categories_tags_pt?: string[];
  categories?: string;
  nutriscore_grade?: string;
};

type ApiResponse = { status?: number; status_verbose?: string; product?: ApiProduct };

function tidyCategory(tag: string): string {
  const t = tag
    .replace(/^[a-z]{2}:/, "")
    .replace(/-/g, " ")
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function toProduct(code: string, src: ProductSource, p: ApiProduct): ProductInfo {
  const { host, label } = SOURCES[src];
  const fromTags = (p.categories_tags_pt ?? []).map(tidyCategory);
  const fromText = (p.categories ?? "")
    .split(",")
    .map((c) => tidyCategory(c))
    .filter(Boolean);
  const categories = Array.from(new Set(fromTags.length ? fromTags : fromText)).slice(0, 4);
  const grade = (p.nutriscore_grade ?? "").toLowerCase();
  return {
    code,
    name:
      p.product_name_pt ||
      p.product_name ||
      p.generic_name_pt ||
      p.product_name_en ||
      p.product_name_es ||
      null,
    brand: p.brands ? p.brands.split(",")[0].trim() : null,
    quantity: p.quantity || null,
    categories,
    imageUrl: p.image_front_small_url || p.image_front_url || null,
    nutriScore: /^[a-e]$/.test(grade) ? grade.toUpperCase() : null,
    sourceLabel: label,
    sourceUrl: `https://${host}/product/${code}`,
  };
}

async function fetchFrom(
  src: ProductSource,
  code: string,
  signal?: AbortSignal,
): Promise<ApiResponse> {
  const res = await fetch(
    `https://${SOURCES[src].host}/api/v2/product/${code}.json?fields=${FIELDS}`,
    {
      signal,
      headers: { Accept: "application/json" },
    },
  );
  // 404 também vem com JSON (status 0): é "não encontrado", não erro.
  if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as ApiResponse;
}

/** O Open Food Facts avisa quando o código existe noutra base da família ("different product type: beauty"). */
function otherType(verbose: string | undefined): ProductSource | null {
  const m = /different product type:\s*([a-z_]+)/i.exec(verbose ?? "");
  if (!m) return null;
  const t = m[1].toLowerCase();
  if (t === "beauty") return "beauty";
  if (t === "petfood" || t === "pet_food") return "petfood";
  if (t === "product") return "product";
  if (t === "food") return "food";
  return null;
}

/** Procura o código no Open Food Facts e, se ele indicar, na base irmã certa. */
export async function lookupProduct(rawCode: string, signal?: AbortSignal): Promise<LookupResult> {
  const code = cleanCode(rawCode);
  const addUrl = `https://world.openfoodfacts.org/cgi/product.pl?code=${code}`;
  try {
    let src: ProductSource = "food";
    let data = await fetchFrom(src, code, signal);
    const moved = data.status === 1 ? null : otherType(data.status_verbose);
    if (moved && moved !== src) {
      src = moved;
      data = await fetchFrom(src, code, signal);
    }
    if (data.status === 1 && data.product)
      return { status: "found", product: toProduct(code, src, data.product) };
    return { status: "not_found", code, addUrl };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return {
      status: "error",
      code,
      message: "Não deu para consultar a base aberta agora. Confira a internet e tente de novo.",
    };
  }
}
