// AMT Atende — CPF e CNPJ do cadastro (um teste grátis por documento). Funções puras.
// O CNPJ aceita o formato alfanumérico da Receita (IN RFB 2.229/2024, a partir de julho de 2026): as 12 primeiras
// posições podem ter letras e os 2 dígitos verificadores continuam numéricos (valor de cada caractere = código ASCII − 48).

export type TipoDocumento = "cpf" | "cnpj";

/** Só letras maiúsculas e números (tira ponto, barra, traço e espaço). */
export function limparDocumento(valor: string): string {
  return valor.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

function cnpjValido(d: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const valor = (c: string) => c.charCodeAt(0) - 48;
  const dv = (n: number) => {
    const pesos =
      n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < n; i++) soma += valor(d[i]) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

/** Tipo do documento se ele for válido; `null` se não for CPF nem CNPJ válido. */
export function validarDocumento(valor: string): { tipo: TipoDocumento; numero: string } | null {
  const d = limparDocumento(valor);
  if (d.length === 11 && cpfValido(d)) return { tipo: "cpf", numero: d };
  if (d.length === 14 && cnpjValido(d)) return { tipo: "cnpj", numero: d };
  return null;
}

export function formatarDocumento(numero: string): string {
  const d = limparDocumento(numero);
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
  return d;
}
