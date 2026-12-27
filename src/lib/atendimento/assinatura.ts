// AMT Atende — quem pode usar: teste grátis de 14 dias e depois a mensalidade (decisão do dono, 26/12/2026).
// Única regra de acesso: o painel, o motor (WhatsApp/Instagram) e o servidor perguntam aqui. Função pura.

export const DIAS_TESTE = 14;
/** Dias depois do vencimento em que o robô ainda responde (com aviso no painel). */
export const DIAS_TOLERANCIA = 3;

export type StatusAssinatura = "teste" | "ativa" | "cancelada" | "suspensa";

export type AssinaturaAtd = {
  status: StatusAssinatura;
  teste_fim: string | null;
  /** Pago até (fim do período da última mensalidade paga). */
  periodo_fim: string | null;
  /** Quando escolheu o plano (já assinou: o teste espera a 1ª fatura, com a mesma tolerância da mensalidade). */
  assinada_em?: string | null;
};

export type Acesso = {
  liberado: boolean;
  /** encerrando: cancelou, e o robô responde até o fim do que já foi pago (ou do teste). */
  situacao: "teste" | "em_dia" | "atrasada" | "encerrando" | "bloqueada";
  /** Dias até o fim do teste, do período pago ou da tolerância (arredondado para cima; 0 = acaba hoje). */
  dias: number;
  aviso: string | null;
};

const DIA_MS = 86400_000;

function diasAte(fim: number, agora: number): number {
  return Math.max(0, Math.ceil((fim - agora) / DIA_MS));
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

function dataCurta(ms: number) {
  return new Date(ms).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  });
}

function ms(iso: string | null): number {
  const v = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(v) ? v : NaN;
}

const BLOQUEADA = (aviso: string): Acesso => ({
  liberado: false,
  situacao: "bloqueada",
  dias: 0,
  aviso,
});

export function acessoDaAssinatura(a: AssinaturaAtd | null, agora: Date): Acesso {
  const t = agora.getTime();
  if (!a) return BLOQUEADA("Conta sem assinatura.");
  if (a.status === "suspensa") return BLOQUEADA("A assinatura está suspensa. Fale com a AMT.");

  if (a.status === "cancelada") {
    const fim = Math.max(ms(a.periodo_fim) || 0, ms(a.teste_fim) || 0);
    if (fim > t)
      return {
        liberado: true,
        situacao: "encerrando",
        dias: diasAte(fim, t),
        aviso: `Assinatura cancelada: o robô responde até ${dataCurta(fim)}. Assine de novo para continuar.`,
      };
    return BLOQUEADA("A assinatura foi cancelada e o robô parou. Assine de novo para ele voltar.");
  }

  const assinou = Boolean(a.assinada_em);

  if (a.status === "teste") {
    const fim = ms(a.teste_fim);
    if (Number.isFinite(fim) && t < fim) {
      const dias = diasAte(fim, t);
      return {
        liberado: true,
        situacao: "teste",
        dias,
        aviso:
          dias > 3
            ? null
            : assinou
              ? `Seu teste grátis acaba em ${plural(dias, "dia", "dias")}. Pague a primeira mensalidade na tela Assinatura.`
              : `Seu teste grátis acaba em ${plural(dias, "dia", "dias")}. Assine para o robô continuar respondendo.`,
      };
    }
    // Já assinou: a 1ª fatura tem a mesma tolerância da mensalidade (boleto leva até 3 dias úteis para compensar).
    if (assinou && Number.isFinite(fim) && t < fim + DIAS_TOLERANCIA * DIA_MS) {
      const dias = diasAte(fim + DIAS_TOLERANCIA * DIA_MS, t);
      return {
        liberado: true,
        situacao: "atrasada",
        dias,
        aviso: `O teste acabou e a primeira mensalidade ainda não entrou. O robô para em ${plural(dias, "dia", "dias")} se o pagamento não entrar.`,
      };
    }
    return BLOQUEADA(
      assinou
        ? "O teste acabou e a primeira mensalidade não entrou. Pague a fatura para o robô voltar."
        : "O teste grátis acabou. Assine para o robô voltar a responder.",
    );
  }

  // ativa
  const pagoAte = ms(a.periodo_fim);
  if (!Number.isFinite(pagoAte)) return BLOQUEADA("Aguardando o primeiro pagamento.");
  if (t < pagoAte) {
    const dias = diasAte(pagoAte, t);
    return {
      liberado: true,
      situacao: "em_dia",
      dias,
      aviso:
        dias > 3
          ? null
          : `A mensalidade vence ${dias === 0 ? "hoje" : `em ${plural(dias, "dia", "dias")}`}. Pague na tela Assinatura.`,
    };
  }
  const limite = pagoAte + DIAS_TOLERANCIA * DIA_MS;
  if (t < limite) {
    const dias = diasAte(limite, t);
    return {
      liberado: true,
      situacao: "atrasada",
      dias,
      aviso: `A mensalidade venceu. O robô para em ${plural(dias, "dia", "dias")} se o pagamento não entrar.`,
    };
  }
  return BLOQUEADA("A mensalidade está atrasada e o robô parou. Pague para ele voltar.");
}
