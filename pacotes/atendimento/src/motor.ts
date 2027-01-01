// AMT Assist — motor do atendimento: (estado da conversa + mensagem recebida + fluxos) → respostas + novo estado.
// Função pura, sem rede nem banco: a mesma conta serve o WhatsApp, o Instagram e o simulador do editor.
// Regra de ouro (decisão do dono): só receptivo. O motor só roda quando chega mensagem do cliente; ele nunca
// inicia conversa. Quem chama decide antes se a conversa está com a equipe (pausa) e se a mensagem é de robô/grupo.
import type { Bloco, BlocoDe, Fluxo } from "./fluxo.ts";
import { contemPalavra, interpolar, normalizar } from "./texto.ts";
import {
  FUSO_PADRAO,
  estaAberto,
  momentoNoFuso,
  resumirGrade,
  type GradeHorario,
} from "./horario.ts";
import { centavosDeTexto, gerarPix, type ConfigPix, type TipoChave } from "./pix.ts";

export type FluxoPublicado = { id: string; nome: string; fluxo: Fluxo; ativo: boolean };

export type Estado = {
  /** robo: o motor responde · humano: a equipe assumiu (o motor não responde) · encerrada: próxima mensagem recomeça. */
  status: "robo" | "humano" | "encerrada";
  fluxoId: string | null;
  aguardando: { blocoId: string; tipo: "menu" | "pergunta"; tentativas: number } | null;
  variaveis: Record<string, string>;
  etiquetas: string[];
  /** ISO da última vez que o motor mexeu na conversa. */
  atualizadoEm: string;
};

export type Midia = NonNullable<BlocoDe<"mensagem">["midia"]>;
export type Localizacao = NonNullable<BlocoDe<"mensagem">["localizacao"]>;

export type Acao =
  | { tipo: "texto"; texto: string }
  | { tipo: "menu"; texto: string; opcoes: { numero: number; rotulo: string }[] }
  | { tipo: "midia"; midia: Midia; legenda?: string }
  | { tipo: "localizacao"; localizacao: Localizacao }
  /** O canal manda o QR (imagem gerada do copia e cola), o copia e cola e a chave, cada um numa mensagem. */
  | {
      tipo: "pix";
      copiaECola: string;
      chave: string;
      tipoChave: TipoChave;
      valorCentavos: number | null;
      enviarQr: boolean;
      enviarCopiaECola: boolean;
      enviarChave: boolean;
    }
  | { tipo: "etiquetas"; adicionar: string[]; remover: string[]; nota?: string }
  /** Pedido ao sistema (ex.: registrar a aula experimental): quem chama executa; o simulador só mostra. */
  | { tipo: "sistema"; fonte: string; dados: Record<string, string> }
  | { tipo: "transferir"; motivo: "bloco" | "tentativas" | "laco" }
  | { tipo: "encerrar" };

/** Resposta de uma fonte do bloco Consulta, já com os dados de verdade (o motor não busca nada). */
export type RespostaConsulta = {
  /** ok: respondeu · vazio: não há nada (ex.: nenhuma mensalidade em aberto) · sem_cadastro: contato desconhecido. */
  situacao: "ok" | "vazio" | "sem_cadastro";
  /** O que vai para o contato (texto, PIX, mídia...) e pedidos ao sistema. */
  acoes: Acao[];
  /** Guardadas na conversa, para as próximas mensagens ({faixa}, {valor}...) e as Condições. */
  variaveis?: Record<string, string>;
};

/**
 * Resolve a fonte com os dados já carregados (síncrono, para o motor continuar puro). `null` = fonte indisponível
 * agora: o motor chama a equipe em vez de inventar resposta.
 */
export type ResolverConsulta = (
  fonte: string,
  variaveis: Readonly<Record<string, string>>,
) => RespostaConsulta | null;

export type Entrada = {
  texto: string;
  recebidaEm: Date;
  /** É a primeira mensagem desse contato para a empresa (abre os fluxos com gatilho "primeira"). */
  primeiraDoContato: boolean;
};

export type Contexto = {
  fluxos: readonly FluxoPublicado[];
  nomeEmpresa: string;
  nomeContato?: string;
  horario?: GradeHorario | null;
  fuso?: string;
  /** Só para o simulador: decide aberto/fechado sem mexer no horário (que continua no texto {horario}). */
  forcarHorario?: "aberto" | "fechado";
  /** Chave PIX da empresa (atd_config.pix), para o bloco PIX. */
  pix?: ConfigPix | null;
  /** Conversa parada há mais que isso recomeça do Início (padrão 12 h). */
  reiniciarAposHoras?: number;
  /** Fontes do bloco Consulta (sem ele, o bloco chama a equipe). */
  consultar?: ResolverConsulta;
};

export type Resultado = { acoes: Acao[]; estado: Estado };

const MAX_PASSOS = 40;
const REINICIAR_PADRAO_H = 12;

export function estadoInicial(agora: Date): Estado {
  return {
    status: "encerrada",
    fluxoId: null,
    aguardando: null,
    variaveis: {},
    etiquetas: [],
    atualizadoEm: agora.toISOString(),
  };
}

/** "ok", "obrigado", "valeu", 👍…: depois de um atendimento encerrado, isso não recomeça o fluxo (evita menu em laço). */
export function ehSoAgradecimento(texto: string): boolean {
  const semEmoji = texto.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, "").trim();
  if (!semEmoji) return texto.trim().length > 0;
  const n = normalizar(semEmoji);
  return /^(ok(ay|ei)?|ta|t[aá] bom|blz|beleza|certo|entendi|obrigad[oa]s?|obg|brigad[oa]|valeu|vlw|show|perfeito|otimo|top|de nada|tchau|ate mais|boa noite|boa tarde|bom dia)( (obrigad[oa]s?|valeu|mesmo|muito|demais|viu|ai|entao))*$/.test(
    n,
  );
}

function expirou(estado: Estado, agora: Date, horas: number): boolean {
  const ultimo = Date.parse(estado.atualizadoEm);
  return !Number.isFinite(ultimo) || agora.getTime() - ultimo > horas * 3600_000;
}

/** Fluxo que abre a conversa: palavra-chave > primeira mensagem do contato > qualquer mensagem. */
export function escolherFluxo(
  fluxos: readonly FluxoPublicado[],
  entrada: Entrada,
): FluxoPublicado | null {
  const ativos = fluxos.filter((f) => f.ativo);
  const gatilho = (f: FluxoPublicado) =>
    f.fluxo.blocos.find((b): b is BlocoDe<"inicio"> => b.tipo === "inicio");
  const porPalavra = ativos.find((f) => {
    const i = gatilho(f);
    return i?.gatilho === "palavra" && contemPalavra(entrada.texto, i.palavras);
  });
  if (porPalavra) return porPalavra;
  if (entrada.primeiraDoContato) {
    const primeira = ativos.find((f) => gatilho(f)?.gatilho === "primeira");
    if (primeira) return primeira;
  }
  return ativos.find((f) => gatilho(f)?.gatilho === "qualquer") ?? null;
}

/** Opção escolhida no menu: pelo número ("2", "2 - reservas"), pelo texto da opção ou pelas palavras dela. */
export function escolherOpcao(
  menu: BlocoDe<"menu">,
  texto: string,
): BlocoDe<"menu">["opcoes"][number] | null {
  const n = normalizar(texto);
  const num = /^(?:opcao |op |numero |n )?(\d{1,2})(?: |$)/.exec(n);
  if (num) {
    const i = Number(num[1]) - 1;
    return menu.opcoes[i] ?? null;
  }
  const exata = menu.opcoes.find((o) => normalizar(o.rotulo) === n);
  if (exata) return exata;
  const candidatas = menu.opcoes.filter((o) => contemPalavra(texto, [o.rotulo, ...o.palavras]));
  return candidatas.length === 1 ? candidatas[0] : null;
}

const INVALIDO_PADRAO: Record<BlocoDe<"pergunta">["validacao"], string> = {
  texto: "Pode me responder em texto, por favor?",
  numero: "Não entendi o número. Pode mandar só o número? Ex.: 2",
  data: "Não entendi a data. Pode mandar assim: 15/01 ou 15/01/2027?",
  telefone: "Não entendi o telefone. Pode mandar com DDD? Ex.: 82 99999-0000",
  email: "Não entendi o e-mail. Pode conferir e mandar de novo?",
};

/** Valor guardado na variável, ou `null` se a resposta não vale para a validação pedida. */
export function validarResposta(
  validacao: BlocoDe<"pergunta">["validacao"],
  texto: string,
): string | null {
  const t = texto.trim();
  switch (validacao) {
    case "texto":
      return t ? t.slice(0, 500) : null;
    case "numero": {
      const m = /-?\d+(?:[.,]\d+)?/.exec(t);
      return m ? m[0].replace(",", ".") : null;
    }
    case "data": {
      const m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(t);
      if (!m) return null;
      const d = Number(m[1]);
      const mes = Number(m[2]);
      const ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : 2024; // 2024: ano bissexto, aceita 29/02 sem ano
      const dt = new Date(Date.UTC(ano, mes - 1, d));
      if (dt.getUTCDate() !== d || dt.getUTCMonth() !== mes - 1) return null;
      const dd = String(d).padStart(2, "0");
      const mm = String(mes).padStart(2, "0");
      return m[3] ? `${dd}/${mm}/${ano}` : `${dd}/${mm}`;
    }
    case "telefone": {
      const d = t.replace(/\D/g, "");
      return d.length >= 10 && d.length <= 13 ? d : null;
    }
    case "email": {
      const e = t.toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
    }
  }
}

function numero(v: string | undefined): number | null {
  if (v === undefined) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function regraVale(
  r: BlocoDe<"condicao">["regras"][number],
  estado: Estado,
  agora: Date,
  fuso: string,
): boolean {
  const alvo = normalizar(r.valor);
  if (r.campo.tipo === "dia_semana") {
    const dias = r.valor
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map(Number);
    const hoje = momentoNoFuso(agora, fuso).dia;
    const tem = dias.includes(hoje);
    return r.operador === "nao_existe" ? !tem : tem;
  }
  if (r.campo.tipo === "etiqueta") {
    const etiquetas = estado.etiquetas.map(normalizar);
    switch (r.operador) {
      case "existe":
        return alvo ? etiquetas.includes(alvo) : etiquetas.length > 0;
      case "nao_existe":
        return alvo ? !etiquetas.includes(alvo) : etiquetas.length === 0;
      case "contem":
        return etiquetas.some((e) => e.includes(alvo));
      default:
        return etiquetas.includes(alvo);
    }
  }
  const valor = estado.variaveis[r.campo.nome];
  switch (r.operador) {
    case "existe":
      return !!valor?.trim();
    case "nao_existe":
      return !valor?.trim();
    case "igual":
      return valor !== undefined && normalizar(valor) === alvo;
    case "contem":
      return valor !== undefined && normalizar(valor).includes(alvo);
    case "maior":
    case "menor": {
      const a = numero(valor);
      const b = numero(r.valor);
      if (a === null || b === null) return false;
      return r.operador === "maior" ? a > b : a < b;
    }
  }
}

type Execucao = {
  acoes: Acao[];
  estado: Estado;
  fluxos: readonly FluxoPublicado[];
  ctx: Contexto;
  agora: Date;
};

function valoresDe(ex: Execucao): Record<string, string | undefined> {
  const primeiroNome = ex.ctx.nomeContato?.trim().split(/\s+/)[0];
  return {
    ...ex.estado.variaveis,
    nome: primeiroNome,
    empresa: ex.ctx.nomeEmpresa,
    horario: resumirGrade(ex.ctx.horario),
  };
}

function texto(ex: Execucao, modelo: string): string {
  return interpolar(modelo, valoresDe(ex));
}

function transferir(ex: Execucao, motivo: "bloco" | "tentativas" | "laco", aviso?: string) {
  if (aviso) ex.acoes.push({ tipo: "texto", texto: texto(ex, aviso) });
  ex.acoes.push({ tipo: "transferir", motivo });
  ex.estado.status = "humano";
  ex.estado.aguardando = null;
}

const AVISO_TRANSFERENCIA = "Vou chamar alguém da equipe para te ajudar. Aguarde um pouquinho 🙂";

function abertoAgora(ex: Execucao, fuso: string): boolean {
  if (ex.ctx.forcarHorario) return ex.ctx.forcarHorario === "aberto";
  return estaAberto(ex.ctx.horario, ex.agora, fuso);
}

/** Executa a partir de um bloco até parar (pergunta, menu, transferir, encerrar ou fim do caminho). */
function executar(ex: Execucao, fluxoId: string, blocoInicial: string | undefined) {
  let fluxo = ex.fluxos.find((f) => f.id === fluxoId);
  let blocoId = blocoInicial;
  ex.estado.fluxoId = fluxoId;
  ex.estado.status = "robo";
  ex.estado.aguardando = null;
  const fuso = ex.ctx.fuso ?? FUSO_PADRAO;

  for (let passos = 0; blocoId && fluxo; passos++) {
    if (passos >= MAX_PASSOS) {
      transferir(ex, "laco", AVISO_TRANSFERENCIA);
      return;
    }
    const b: Bloco | undefined = fluxo.fluxo.blocos.find((x) => x.id === blocoId);
    if (!b) break;

    switch (b.tipo) {
      case "inicio":
        blocoId = b.proximo;
        break;
      case "mensagem":
        if (b.midia)
          ex.acoes.push({
            tipo: "midia",
            midia: b.midia,
            legenda: b.texto.trim() ? texto(ex, b.texto) : undefined,
          });
        else if (b.texto.trim()) ex.acoes.push({ tipo: "texto", texto: texto(ex, b.texto) });
        if (b.localizacao) ex.acoes.push({ tipo: "localizacao", localizacao: b.localizacao });
        blocoId = b.proximo;
        break;
      case "pix": {
        const gerado = ex.ctx.pix
          ? gerarPix(ex.ctx.pix, {
              valorCentavos:
                b.valor.tipo === "fixo"
                  ? b.valor.centavos
                  : b.valor.tipo === "variavel"
                    ? centavosDeTexto(ex.estado.variaveis[b.valor.nome])
                    : null,
              descricao: b.descricao ? texto(ex, b.descricao) : undefined,
            })
          : null;
        if (!gerado) {
          // Chave apagada depois de publicar: em vez de mandar PIX errado, chama a equipe.
          transferir(ex, "bloco", AVISO_TRANSFERENCIA);
          return;
        }
        if (b.texto.trim()) ex.acoes.push({ tipo: "texto", texto: texto(ex, b.texto) });
        ex.acoes.push({
          tipo: "pix",
          copiaECola: gerado.copiaECola,
          chave: gerado.chave,
          tipoChave: ex.ctx.pix!.tipoChave,
          valorCentavos: gerado.valorCentavos,
          enviarQr: b.enviarQr,
          enviarCopiaECola: b.enviarCopiaECola,
          enviarChave: b.enviarChave,
        });
        if (b.textoDepois?.trim())
          ex.acoes.push({ tipo: "texto", texto: texto(ex, b.textoDepois) });
        blocoId = b.proximo;
        break;
      }
      case "menu":
        ex.acoes.push({
          tipo: "menu",
          texto: texto(ex, b.texto),
          opcoes: b.opcoes.map((o, i) => ({ numero: i + 1, rotulo: texto(ex, o.rotulo) })),
        });
        ex.estado.aguardando = { blocoId: b.id, tipo: "menu", tentativas: 0 };
        return;
      case "pergunta":
        ex.acoes.push({ tipo: "texto", texto: texto(ex, b.texto) });
        ex.estado.aguardando = { blocoId: b.id, tipo: "pergunta", tentativas: 0 };
        return;
      case "condicao": {
        const regra = b.regras.find((r) => regraVale(r, ex.estado, ex.agora, fuso));
        blocoId = regra ? regra.proximo : b.senao;
        break;
      }
      case "horario":
        blocoId = abertoAgora(ex, fuso) ? b.aberto : b.fechado;
        break;
      case "transferir": {
        const fora = b.textoForaHorario && !abertoAgora(ex, fuso);
        transferir(ex, "bloco", fora ? b.textoForaHorario : b.texto);
        return;
      }
      case "etiqueta": {
        const remover = new Set(b.remover.map(normalizar));
        const atuais = ex.estado.etiquetas.filter((e) => !remover.has(normalizar(e)));
        for (const e of b.adicionar)
          if (!atuais.some((a) => normalizar(a) === normalizar(e))) atuais.push(e);
        ex.estado.etiquetas = atuais;
        ex.acoes.push({
          tipo: "etiquetas",
          adicionar: b.adicionar,
          remover: b.remover,
          nota: b.nota ? texto(ex, b.nota) : undefined,
        });
        blocoId = b.proximo;
        break;
      }
      case "ir_para":
        if (b.destino.tipo === "bloco") {
          blocoId = b.destino.bloco;
        } else {
          const destino = b.destino.fluxo;
          const outro = ex.fluxos.find((f) => f.id === destino && f.ativo);
          if (!outro) {
            blocoId = undefined;
            break;
          }
          fluxo = outro;
          ex.estado.fluxoId = outro.id;
          blocoId = outro.fluxo.blocos.find((x) => x.tipo === "inicio")?.id;
        }
        break;
      case "consulta": {
        const r = b.fonte && ex.ctx.consultar ? ex.ctx.consultar(b.fonte, ex.estado.variaveis) : null;
        if (!r) {
          transferir(ex, "bloco", AVISO_TRANSFERENCIA);
          return;
        }
        if (r.variaveis) ex.estado.variaveis = { ...ex.estado.variaveis, ...r.variaveis };
        ex.acoes.push(...r.acoes);
        blocoId =
          r.situacao === "sem_cadastro" && b.semCadastro
            ? b.semCadastro
            : r.situacao === "vazio" && b.vazio
              ? b.vazio
              : b.proximo;
        break;
      }
      case "encerrar":
        if (b.texto?.trim()) ex.acoes.push({ tipo: "texto", texto: texto(ex, b.texto) });
        ex.acoes.push({ tipo: "encerrar" });
        ex.estado.status = "encerrada";
        return;
    }
  }
  // Fim do caminho sem bloco Encerrar: a conversa termina do mesmo jeito.
  ex.estado.status = "encerrada";
  ex.estado.aguardando = null;
}

/** Responde à resposta do cliente para o menu ou a pergunta que estava esperando. */
function responderEspera(ex: Execucao, entrada: Entrada): boolean {
  const espera = ex.estado.aguardando;
  const fluxo = ex.fluxos.find((f) => f.id === ex.estado.fluxoId && f.ativo);
  const bloco = espera && fluxo?.fluxo.blocos.find((b) => b.id === espera.blocoId);
  if (!espera || !fluxo || !bloco) return false;

  if (bloco.tipo === "menu") {
    const opcao = escolherOpcao(bloco, entrada.texto);
    if (opcao) {
      executar(ex, fluxo.id, opcao.proximo);
      return true;
    }
    const tentativas = espera.tentativas + 1;
    if (tentativas >= bloco.tentativas) {
      if (bloco.proximoInvalido) executar(ex, fluxo.id, bloco.proximoInvalido);
      else transferir(ex, "tentativas", AVISO_TRANSFERENCIA);
      return true;
    }
    ex.acoes.push({ tipo: "texto", texto: texto(ex, bloco.textoInvalido) });
    ex.acoes.push({
      tipo: "menu",
      texto: "",
      opcoes: bloco.opcoes.map((o, i) => ({ numero: i + 1, rotulo: texto(ex, o.rotulo) })),
    });
    ex.estado.aguardando = { ...espera, tentativas };
    return true;
  }

  if (bloco.tipo === "pergunta") {
    const valor = validarResposta(bloco.validacao, entrada.texto);
    if (valor !== null) {
      ex.estado.variaveis = { ...ex.estado.variaveis, [bloco.variavel]: valor };
      executar(ex, fluxo.id, bloco.proximo);
      return true;
    }
    const tentativas = espera.tentativas + 1;
    if (tentativas >= bloco.tentativas) {
      if (bloco.proximoInvalido) executar(ex, fluxo.id, bloco.proximoInvalido);
      else transferir(ex, "tentativas", AVISO_TRANSFERENCIA);
      return true;
    }
    ex.acoes.push({
      tipo: "texto",
      texto: texto(ex, bloco.textoInvalido ?? INVALIDO_PADRAO[bloco.validacao]),
    });
    ex.estado.aguardando = { ...espera, tentativas };
    return true;
  }
  return false;
}

/**
 * Próximo passo da conversa. Não altera o `estado` recebido: devolve um novo.
 * Conversa com a equipe (`status: "humano"`) não recebe nada: quem chama devolve ao robô quando a pausa acabar.
 */
export function proximoPasso(estado: Estado | null, entrada: Entrada, ctx: Contexto): Resultado {
  const agora = entrada.recebidaEm;
  const anterior = estado ?? estadoInicial(agora);
  if (anterior.status === "humano") return { acoes: [], estado: anterior };

  const ex: Execucao = {
    acoes: [],
    estado: {
      ...anterior,
      variaveis: { ...anterior.variaveis },
      etiquetas: [...anterior.etiquetas],
      aguardando: anterior.aguardando ? { ...anterior.aguardando } : null,
    },
    fluxos: ctx.fluxos,
    ctx,
    agora,
  };
  const horas = ctx.reiniciarAposHoras ?? REINICIAR_PADRAO_H;
  const parada = expirou(anterior, agora, horas);

  const respondeu =
    anterior.status === "robo" && !parada && anterior.aguardando && responderEspera(ex, entrada);
  if (!respondeu) {
    const recemEncerrada = anterior.status === "encerrada" && anterior.fluxoId !== null && !parada;
    if (recemEncerrada && ehSoAgradecimento(entrada.texto)) {
      return { acoes: [], estado: anterior };
    }
    const fluxo = escolherFluxo(ctx.fluxos, entrada);
    if (!fluxo) {
      // Nenhum fluxo serve para essa mensagem: o robô fica quieto (receptivo, sem resposta genérica inventada).
      return {
        acoes: [],
        estado: {
          ...ex.estado,
          status: "encerrada",
          aguardando: null,
          atualizadoEm: agora.toISOString(),
        },
      };
    }
    const inicio = fluxo.fluxo.blocos.find((b) => b.tipo === "inicio");
    ex.estado.aguardando = null;
    executar(ex, fluxo.id, inicio?.id);
  }

  ex.estado.atualizadoEm = agora.toISOString();
  return { acoes: ex.acoes, estado: ex.estado };
}
