// AMT Assist — utilidades de texto do motor (funções puras, sem rede).

/** Minúsculas, sem acento, sem pontuação nas pontas e com espaços simples: base de toda comparação. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Troca `{variavel}` pelo valor. Variável sem valor vira texto vazio (e o espaço duplo que sobra é limpo), para o
 * cliente nunca ver `{nome}` cru na mensagem.
 */
export function interpolar(modelo: string, valores: Record<string, string | undefined>): string {
  return modelo
    .replace(/\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}/g, (_, nome: string) =>
      (valores[nome] ?? "").trim(),
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!?])/g, "$1")
    .trim();
}

/** Contém alguma das palavras-chave (comparação normalizada, palavra ou expressão inteira). */
export function contemPalavra(texto: string, palavras: readonly string[]): boolean {
  const alvo = ` ${normalizar(texto)} `;
  return palavras.some((p) => {
    const n = normalizar(p);
    return n.length > 0 && alvo.includes(` ${n} `);
  });
}

/** Telefone para mostrar: (82) 99999-8888 no Brasil; +DDI… fora. */
export function formatarTelefone(n: string | null | undefined): string {
  if (!n) return "";
  const d = n.replace(/\D/g, "");
  const m = d.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : d ? `+${d}` : "";
}
