// AMT Atende — PIX direto na chave da empresa (BR Code estático do Banco Central, o "copia e cola"), sem gateway.
// Função pura: a mesma conta serve o motor, o editor (prévia do QR) e o envio pelo canal. O robô não confere o
// pagamento: quem confere é a empresa, no extrato do banco dela.
// Formato: Manual do BR Code (EMV-MPM) + Manual de Padrões para Iniciação do PIX, campo 26 = br.gov.bcb.pix.

export const TIPOS_CHAVE = ["cpf", "cnpj", "telefone", "email", "aleatoria"] as const;
export type TipoChave = (typeof TIPOS_CHAVE)[number];

export type ConfigPix = {
  tipoChave: TipoChave;
  chave: string;
  /** Nome de quem recebe, como está no banco (o BR Code aceita até 25 letras). */
  nome: string;
  /** Cidade de quem recebe (até 15 letras). */
  cidade: string;
};

export const ROTULO_CHAVE: Record<TipoChave, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  telefone: "Celular",
  email: "E-mail",
  aleatoria: "Chave aleatória",
};

const LIMITE_CENTAVOS = 100_000_000; // R$ 1.000.000,00

/** Sem acento e só os caracteres que todo app de banco lê no BR Code. */
function ascii(texto: string, max: number): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .,\-/&@]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** Chave no formato que vai no BR Code, ou `null` se não for válida para o tipo. */
export function normalizarChave(tipo: TipoChave, chave: string): string | null {
  const t = chave.trim();
  switch (tipo) {
    case "cpf": {
      const d = t.replace(/\D/g, "");
      return d.length === 11 ? d : null;
    }
    case "cnpj": {
      const d = t.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
      return /^[0-9A-Z]{12}\d{2}$/.test(d) ? d : null;
    }
    case "telefone": {
      let d = t.replace(/\D/g, "");
      if (d.length === 10 || d.length === 11) d = `55${d}`;
      return /^55\d{10,11}$/.test(d) ? `+${d}` : null;
    }
    case "email": {
      const e = t.toLowerCase();
      return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
    }
    case "aleatoria": {
      const e = t.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(e) ? e : null;
    }
  }
}

/** Erros da configuração do PIX da empresa (vazio = pode gerar). */
export function validarConfigPix(c: Partial<ConfigPix> | null | undefined): string[] {
  const erros: string[] = [];
  if (!c?.tipoChave || !TIPOS_CHAVE.includes(c.tipoChave))
    erros.push("Escolha o tipo da chave PIX.");
  else if (!c.chave || !normalizarChave(c.tipoChave, c.chave))
    erros.push(`A chave não é um ${ROTULO_CHAVE[c.tipoChave]} válido.`);
  if (!c?.nome || ascii(c.nome, 25).length < 2) erros.push("Informe o nome de quem recebe.");
  if (!c?.cidade || ascii(c.cidade, 15).length < 2) erros.push("Informe a cidade de quem recebe.");
  return erros;
}

/**
 * Valor escrito pelo cliente ou guardado numa variável → centavos. Aceita "150", "150,00", "R$ 1.234,56",
 * "1234.5". `null` se não der para entender ou passar de R$ 1 milhão.
 */
export function centavosDeTexto(texto: string | undefined | null): number | null {
  if (!texto) return null;
  let t = texto.replace(/r\$|\s/gi, "");
  if (!/^\d[\d.,]*$/.test(t)) return null;
  if (t.includes(",")) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (!/^\d+\.\d{1,2}$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const centavos = Math.round(Number(t) * 100);
  return centavos > 0 && centavos <= LIMITE_CENTAVOS ? centavos : null;
}

export function formatarCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function campo(id: string, valor: string): string {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como pede o BR Code. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export type PixGerado = { copiaECola: string; chave: string; valorCentavos: number | null };

/**
 * BR Code estático (pode ser pago mais de uma vez). Sem `valorCentavos`, quem paga digita o valor no banco.
 * `descricao` aparece para quem paga em parte dos bancos; `identificador` (txid) vai no extrato da empresa.
 */
export function gerarPix(
  config: ConfigPix,
  opcoes: { valorCentavos?: number | null; descricao?: string; identificador?: string } = {},
): PixGerado | null {
  if (validarConfigPix(config).length) return null;
  const chave = normalizarChave(config.tipoChave, config.chave)!;
  const valor = opcoes.valorCentavos ?? null;
  if (valor !== null && (!Number.isInteger(valor) || valor <= 0 || valor > LIMITE_CENTAVOS))
    return null;

  // Campo 26 tem no máximo 99 caracteres: a descrição encolhe para caber.
  const gui = campo("00", "br.gov.bcb.pix") + campo("01", chave);
  const espaco = 99 - gui.length - 4;
  const descricao = espaco > 0 ? ascii(opcoes.descricao ?? "", Math.min(espaco, 72)) : "";
  const conta = gui + (descricao ? campo("02", descricao) : "");

  const txid = (opcoes.identificador ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const corpo =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    (valor !== null ? campo("54", (valor / 100).toFixed(2)) : "") +
    campo("58", "BR") +
    campo("59", ascii(config.nome, 25)) +
    campo("60", ascii(config.cidade, 15)) +
    campo("62", campo("05", txid)) +
    "6304";
  return { copiaECola: corpo + crc16(corpo), chave, valorCentavos: valor };
}
