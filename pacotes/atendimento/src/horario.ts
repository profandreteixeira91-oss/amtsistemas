// AMT Assist — horário de atendimento da empresa (funções puras). Tudo no fuso da empresa, nunca no do servidor.

/** 0 = domingo … 6 = sábado (como Date.getDay). */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** "HH:MM" (24 h). Intervalo que passa da meia-noite (ex.: 18:00–02:00) vale até o fim do dia e no começo do seguinte. */
export type Intervalo = { inicio: string; fim: string };
/** Dia sem intervalo = fechado o dia todo. */
export type GradeHorario = Partial<Record<DiaSemana, Intervalo[]>>;

export const FUSO_PADRAO = "America/Sao_Paulo";

export const DIAS_SEMANA: readonly string[] = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];

const MAPA_DIA: Record<string, DiaSemana> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Dia da semana e minuto do dia (0–1439) do instante, no fuso informado. */
export function momentoNoFuso(
  agora: Date,
  fuso: string = FUSO_PADRAO,
): { dia: DiaSemana; minuto: number } {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: fuso,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora);
  const get = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  const hora = Number(get("hour")) % 24;
  return { dia: MAPA_DIA[get("weekday")] ?? 0, minuto: hora * 60 + Number(get("minute")) };
}

export function minutoDe(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

/** A empresa está atendendo nesse instante? Grade vazia = sempre aberta (a empresa não configurou horário). */
export function estaAberto(
  grade: GradeHorario | null | undefined,
  agora: Date,
  fuso: string = FUSO_PADRAO,
): boolean {
  if (!grade || Object.keys(grade).length === 0) return true;
  const { dia, minuto } = momentoNoFuso(agora, fuso);
  const ontem = ((dia + 6) % 7) as DiaSemana;

  for (const iv of grade[dia] ?? []) {
    const ini = minutoDe(iv.inicio);
    const fim = minutoDe(iv.fim);
    if (ini === null || fim === null) continue;
    if (fim > ini ? minuto >= ini && minuto < fim : minuto >= ini) return true;
  }
  // Intervalo de ontem que passa da meia-noite (ex.: sábado 18:00–02:00 cobre domingo 00:00–02:00).
  for (const iv of grade[ontem] ?? []) {
    const ini = minutoDe(iv.inicio);
    const fim = minutoDe(iv.fim);
    if (ini === null || fim === null) continue;
    if (fim <= ini && minuto < fim) return true;
  }
  return false;
}

/** Ordem de leitura da semana no Brasil: segunda primeiro, domingo por último. */
const ORDEM_LEITURA: readonly DiaSemana[] = [1, 2, 3, 4, 5, 6, 0];
export const MAX_INTERVALOS_DIA = 4;

/** Fusos do Brasil (sem horário de verão desde 2019). */
export const FUSOS_BRASIL: readonly { valor: string; rotulo: string }[] = [
  { valor: "America/Sao_Paulo", rotulo: "Horário de Brasília" },
  { valor: "America/Noronha", rotulo: "Fernando de Noronha (+1h)" },
  { valor: "America/Manaus", rotulo: "Amazonas, MT, MS, RO e RR (−1h)" },
  { valor: "America/Rio_Branco", rotulo: "Acre (−2h)" },
];

/** Grade sem dias fora de 0–6, com os intervalos em ordem e horas no formato HH:MM. */
export function normalizarGrade(grade: GradeHorario): GradeHorario {
  const saida: GradeHorario = {};
  const hhmm = (t: string) => {
    const m = minutoDe(t);
    return m === null
      ? t.trim()
      : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  for (const d of [0, 1, 2, 3, 4, 5, 6] as DiaSemana[]) {
    const lista = grade[d];
    if (!lista) continue;
    saida[d] = lista
      .map((iv) => ({ inicio: hhmm(iv.inicio), fim: hhmm(iv.fim) }))
      .sort((a, b) => (minutoDe(a.inicio) ?? 0) - (minutoDe(b.inicio) ?? 0));
  }
  return saida;
}

/** Problemas da grade (vazio = pode salvar). */
export function validarGrade(grade: GradeHorario): string[] {
  const erros: string[] = [];
  for (const d of ORDEM_LEITURA) {
    const lista = grade[d] ?? [];
    const nome = DIAS_SEMANA[d];
    if (lista.length > MAX_INTERVALOS_DIA)
      erros.push(`${nome}: no máximo ${MAX_INTERVALOS_DIA} horários por dia.`);
    const faixas: [number, number][] = [];
    for (const iv of lista) {
      const ini = minutoDe(iv.inicio);
      const fim = minutoDe(iv.fim);
      if (ini === null || fim === null) {
        erros.push(`${nome}: confira os horários (use HH:MM).`);
        continue;
      }
      if (ini === fim) {
        erros.push(`${nome}: o início e o fim não podem ser iguais.`);
        continue;
      }
      faixas.push([ini, fim > ini ? fim : 1440]);
    }
    faixas.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < faixas.length; i++) {
      if (faixas[i][0] < faixas[i - 1][1]) {
        erros.push(`${nome}: dois horários se sobrepõem.`);
        break;
      }
    }
  }
  return erros;
}

function hora(hhmm: string): string {
  const m = minutoDe(hhmm);
  if (m === null) return hhmm;
  const h = Math.floor(m / 60) % 24;
  const min = m % 60;
  return min ? `${h}h${String(min).padStart(2, "0")}` : `${h}h`;
}

function textoIntervalos(lista: readonly Intervalo[]): string {
  return lista.map((iv) => `das ${hora(iv.inicio)} às ${hora(iv.fim)}`).join(" e ");
}

/**
 * Horário por extenso, para o painel e para a variável {horario} das mensagens.
 * Ex.: "segunda a sexta, das 8h às 18h; sábado, das 8h às 12h". Grade vazia = "24 horas, todos os dias".
 */
export function resumirGrade(grade: GradeHorario | null | undefined): string {
  if (!grade || Object.keys(grade).length === 0) return "24 horas, todos os dias";
  const chave = (d: DiaSemana) => JSON.stringify(grade[d] ?? []);
  const abertos = ORDEM_LEITURA.filter((d) => (grade[d] ?? []).length > 0);
  if (!abertos.length) return "fechado";
  if (abertos.length === 7 && ORDEM_LEITURA.every((d) => chave(d) === chave(1)))
    return `todos os dias, ${textoIntervalos(grade[1]!)}`;

  const grupos: { dias: DiaSemana[]; lista: Intervalo[] }[] = [];
  for (const d of ORDEM_LEITURA) {
    const lista = grade[d] ?? [];
    if (!lista.length) continue;
    const ultimo = grupos[grupos.length - 1];
    const anterior = ultimo?.dias[ultimo.dias.length - 1];
    const vizinho =
      anterior !== undefined && ORDEM_LEITURA.indexOf(d) === ORDEM_LEITURA.indexOf(anterior) + 1;
    if (ultimo && vizinho && JSON.stringify(ultimo.lista) === JSON.stringify(lista))
      ultimo.dias.push(d);
    else grupos.push({ dias: [d], lista });
  }
  return grupos
    .map((g) => {
      const primeiro = DIAS_SEMANA[g.dias[0]];
      const ultimo = DIAS_SEMANA[g.dias[g.dias.length - 1]];
      const dias =
        g.dias.length === 1
          ? primeiro
          : g.dias.length === 2
            ? `${primeiro} e ${ultimo}`
            : `${primeiro} a ${ultimo}`;
      return `${dias}, ${textoIntervalos(g.lista)}`;
    })
    .join("; ");
}
