// Painel de edição do bloco selecionado. Cada mudança vira um bloco novo (`onMudar`); o editor salva sozinho.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  KeyRound,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useAdaptador } from "./adaptador.tsx";
import { Button } from "./ui/button.tsx";
import { Checkbox } from "./ui/checkbox.tsx";
import { Input } from "./ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select.tsx";
import { Textarea } from "./ui/textarea.tsx";
import { Campo } from "./ui/campo.tsx";
import {
  NOMES_BLOCOS,
  OPERADORES,
  VALIDACOES,
  type Bloco,
  type BlocoDe,
  type Problema,
} from "../fluxo.ts";
import { centavosDeTexto, type ConfigPix } from "../pix.ts";
import { ACEITA_MIDIA } from "../midia.ts";
import { PreviaPix } from "./Pix.tsx";
import { VISUAL_BLOCOS } from "./blocos-visual.ts";

const NOMES_VALIDACAO: Record<(typeof VALIDACOES)[number], string> = {
  texto: "Texto livre",
  numero: "Número",
  data: "Data (dd/mm)",
  telefone: "Telefone",
  email: "E-mail",
};
const NOMES_OPERADOR: Record<(typeof OPERADORES)[number], string> = {
  igual: "é igual a",
  contem: "contém",
  existe: "existe",
  nao_existe: "não existe",
  maior: "é maior que",
  menor: "é menor que",
};
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

type Props = {
  bloco: Bloco;
  blocos: readonly Bloco[];
  outrosFluxos: readonly { id: string; nome: string }[];
  problemas: readonly Problema[];
  empresaId: string;
  pix: ConfigPix | null;
  onMudar: (b: Bloco) => void;
  onExcluir: () => void;
  onFechar: () => void;
  onConfigurarPix: () => void;
};

export function PainelBloco(props: Props) {
  const { bloco, problemas, onMudar, onExcluir, onFechar } = props;
  const visual = VISUAL_BLOCOS[bloco.tipo];
  const Icone = visual.icone;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${visual.cor}`}>
          <Icone className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-tight">{NOMES_BLOCOS[bloco.tipo]}</p>
          <p className="truncate text-xs text-muted-foreground">{visual.ajuda}</p>
        </div>
        <Button size="icon" variant="ghost" onClick={onFechar} aria-label="Fechar">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {problemas.length ? (
          <ul className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs">
            {problemas.map((p, i) => (
              <li
                key={i}
                className={
                  p.nivel === "erro" ? "text-destructive" : "text-amber-700 dark:text-amber-300"
                }
              >
                {p.mensagem}
              </li>
            ))}
          </ul>
        ) : null}
        <Campo rotulo="Nome do bloco" dica="Opcional. Só aparece aqui no desenho.">
          <Input
            value={bloco.titulo ?? ""}
            maxLength={80}
            onChange={(e) => onMudar({ ...bloco, titulo: e.target.value || undefined })}
          />
        </Campo>
        <Campos {...props} />
      </div>
      {bloco.tipo !== "inicio" ? (
        <div className="border-t px-4 py-3">
          <Button variant="ghost" className="w-full text-destructive" onClick={onExcluir}>
            <Trash2 className="mr-2 h-4 w-4" />
            Excluir bloco
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Campos(props: Props) {
  const { bloco, onMudar } = props;
  switch (bloco.tipo) {
    case "inicio":
      return <CamposInicio bloco={bloco} onMudar={onMudar} />;
    case "mensagem":
      return <CamposMensagem bloco={bloco} onMudar={onMudar} empresaId={props.empresaId} />;
    case "pix":
      return (
        <CamposPix
          bloco={bloco}
          onMudar={onMudar}
          pix={props.pix}
          onConfigurarPix={props.onConfigurarPix}
        />
      );
    case "menu":
      return <CamposMenu bloco={bloco} onMudar={onMudar} />;
    case "pergunta":
      return <CamposPergunta bloco={bloco} onMudar={onMudar} />;
    case "condicao":
      return <CamposCondicao bloco={bloco} onMudar={onMudar} />;
    case "horario":
      return (
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>
            Usa o horário de atendimento da empresa. Enquanto ele não for cadastrado, o robô
            considera que está sempre aberto. Ligue as saídas <strong>Aberto</strong> e{" "}
            <strong>Fechado</strong> no desenho.
          </p>
          <LinkHorario />
          <p className="text-xs">O rascunho já fica salvo; volte depois pelo menu Fluxos.</p>
        </div>
      );
    case "transferir":
      return (
        <>
          <Texto
            rotulo="Mensagem antes de passar"
            valor={bloco.texto}
            onMudar={(texto) => onMudar({ ...bloco, texto })}
          />
          <Texto
            rotulo="Mensagem fora do horário"
            dica="Opcional. Ex.: Nossa equipe volta amanhã às 8h."
            valor={bloco.textoForaHorario ?? ""}
            onMudar={(t) => onMudar({ ...bloco, textoForaHorario: t || undefined })}
          />
        </>
      );
    case "etiqueta":
      return (
        <>
          <Palavras
            rotulo="Adicionar etiquetas"
            valor={bloco.adicionar}
            onMudar={(adicionar) => onMudar({ ...bloco, adicionar })}
          />
          <Palavras
            rotulo="Remover etiquetas"
            valor={bloco.remover}
            onMudar={(remover) => onMudar({ ...bloco, remover })}
          />
          <Texto
            rotulo="Anotação para a equipe"
            dica="Opcional. Aparece na conversa, o cliente não vê."
            valor={bloco.nota ?? ""}
            onMudar={(t) => onMudar({ ...bloco, nota: t || undefined })}
          />
        </>
      );
    case "ir_para":
      return (
        <CamposIrPara
          bloco={bloco}
          onMudar={onMudar}
          blocos={props.blocos}
          outros={props.outrosFluxos}
        />
      );
    case "consulta":
      return <CamposConsulta bloco={bloco} onMudar={onMudar} />;
    case "encerrar":
      return (
        <Texto
          rotulo="Mensagem de despedida"
          dica="Opcional."
          valor={bloco.texto ?? ""}
          onMudar={(t) => onMudar({ ...bloco, texto: t || undefined })}
        />
      );
  }
}

// ---------- peças ----------

function Texto({
  rotulo,
  dica = "Use {nome} (primeiro nome do cliente), {empresa} e {horario} (horário de atendimento por extenso).",
  valor,
  onMudar,
  linhas = 4,
}: {
  rotulo: string;
  dica?: string;
  valor: string;
  onMudar: (v: string) => void;
  linhas?: number;
}) {
  return (
    <Campo rotulo={rotulo} dica={dica}>
      <Textarea
        rows={linhas}
        maxLength={4000}
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
      />
    </Campo>
  );
}

/** Lista de palavras separadas por vírgula (o texto fica livre enquanto a pessoa digita). */
function Palavras({
  rotulo,
  dica = "Separe por vírgula.",
  valor,
  onMudar,
}: {
  rotulo: string;
  dica?: string;
  valor: readonly string[];
  onMudar: (v: string[]) => void;
}) {
  const [texto, setTexto] = useState(valor.join(", "));
  const ultimo = useRef(valor.join(", "));
  useEffect(() => {
    const agora = valor.join(", ");
    if (agora !== ultimo.current) setTexto(agora);
    ultimo.current = agora;
  }, [valor]);
  return (
    <Campo rotulo={rotulo} dica={dica}>
      <Input
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          const lista = e.target.value
            .split(",")
            .map((p) => p.trim().slice(0, 60))
            .filter(Boolean)
            .slice(0, 30);
          ultimo.current = lista.join(", ");
          onMudar(lista);
        }}
      />
    </Campo>
  );
}

function Escolha<T extends string>({
  rotulo,
  valor,
  opcoes,
  onMudar,
}: {
  rotulo: string;
  valor: T;
  opcoes: readonly { valor: T; rotulo: string }[];
  onMudar: (v: T) => void;
}) {
  return (
    <Campo rotulo={rotulo}>
      <Select value={valor} onValueChange={(v) => onMudar(v as T)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

function Marca({
  rotulo,
  valor,
  onMudar,
}: {
  rotulo: ReactNode;
  valor: boolean;
  onMudar: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={valor} onCheckedChange={(v) => onMudar(v === true)} />
      {rotulo}
    </label>
  );
}

const nomeVariavel = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[^a-z_]+/, "")
    .slice(0, 40);

// ---------- por tipo ----------

function CamposConsulta({
  bloco,
  onMudar,
}: {
  bloco: BlocoDe<"consulta">;
  onMudar: (b: Bloco) => void;
}) {
  const { consultas } = useAdaptador();
  const fontes = consultas?.fontes ?? [];
  const atual = fontes.find((f) => f.fonte === bloco.fonte);
  return (
    <>
      <Campo rotulo="O que consultar">
        <Select value={bloco.fonte || undefined} onValueChange={(fonte) => onMudar({ ...bloco, fonte })}>
          <SelectTrigger>
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
          <SelectContent>
            {fontes.map((f) => (
              <SelectItem key={f.fonte} value={f.fonte}>
                {f.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Campo>
      {atual ? <p className="text-sm text-muted-foreground">{atual.ajuda}</p> : null}
      <div className="space-y-1.5 rounded-lg bg-foreground/[0.03] p-3 text-xs text-muted-foreground">
        <p>
          O robô busca os dados na hora e responde sozinho. Depois, segue pela saída que servir:
        </p>
        <p>
          <strong className="text-foreground">Respondeu</strong>: mandou a resposta.
        </p>
        <p>
          <strong className="text-foreground">Nada encontrado</strong>: não havia o que mostrar (ex.: nenhuma mensalidade em
          aberto). Sem ligação, segue por Respondeu.
        </p>
        <p>
          <strong className="text-foreground">Sem cadastro</strong>: o número não é de ninguém cadastrado. Sem ligação, segue
          por Respondeu.
        </p>
      </div>
    </>
  );
}

function LinkHorario() {
  const { Link, rotas } = useAdaptador();
  if (!rotas.horario) return null;
  return (
    <Button asChild size="sm" variant="outline">
      <Link to={rotas.horario}>Configurar o horário</Link>
    </Button>
  );
}

function CamposInicio({
  bloco,
  onMudar,
}: {
  bloco: BlocoDe<"inicio">;
  onMudar: (b: Bloco) => void;
}) {
  return (
    <>
      <Escolha
        rotulo="Começa quando o cliente mandar"
        valor={bloco.gatilho}
        opcoes={[
          { valor: "qualquer", rotulo: "Qualquer mensagem" },
          { valor: "primeira", rotulo: "A primeira mensagem dele" },
          { valor: "palavra", rotulo: "Uma palavra-chave" },
        ]}
        onMudar={(gatilho) => onMudar({ ...bloco, gatilho })}
      />
      {bloco.gatilho === "palavra" ? (
        <Palavras
          rotulo="Palavras-chave"
          dica="Ex.: reserva, cardápio, passeio. Separe por vírgula."
          valor={bloco.palavras}
          onMudar={(palavras) => onMudar({ ...bloco, palavras })}
        />
      ) : null}
    </>
  );
}

function CamposMensagem({
  bloco,
  onMudar,
  empresaId,
}: {
  bloco: BlocoDe<"mensagem">;
  onMudar: (b: Bloco) => void;
  empresaId: string;
}) {
  const { enviarMidia, avisar } = useAdaptador();
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const midia = await enviarMidia(arquivo);
      onMudar({ ...bloco, midia });
    } catch (e) {
      avisar.erro(e instanceof Error ? e.message : "Não consegui enviar o arquivo.");
    } finally {
      setEnviando(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <>
      <Texto
        rotulo={bloco.midia ? "Legenda" : "Texto"}
        valor={bloco.texto}
        onMudar={(texto) => onMudar({ ...bloco, texto })}
      />
      <div className="space-y-2">
        <span className="text-sm font-medium">Imagem, vídeo, áudio ou PDF</span>
        {bloco.midia ? (
          <div className="space-y-2 rounded-lg border p-2">
            {bloco.midia.tipo === "imagem" ? (
              <img
                src={bloco.midia.url}
                alt=""
                className="max-h-48 w-full rounded-md object-contain"
              />
            ) : bloco.midia.tipo === "video" ? (
              <video src={bloco.midia.url} controls className="max-h-48 w-full rounded-md" />
            ) : bloco.midia.tipo === "audio" ? (
              <audio src={bloco.midia.url} controls className="w-full" />
            ) : (
              <p className="truncate text-sm">📄 {bloco.midia.nome ?? "Documento"}</p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={enviando}
                onClick={() => entrada.current?.click()}
              >
                Trocar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onMudar({ ...bloco, midia: undefined })}
              >
                Tirar
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={enviando}
            onClick={() => entrada.current?.click()}
          >
            {enviando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Paperclip className="mr-2 h-4 w-4" />
            )}
            Anexar arquivo
          </Button>
        )}
        <input
          ref={entrada}
          type="file"
          accept={ACEITA_MIDIA}
          className="hidden"
          onChange={(e) => escolher(e.target.files?.[0])}
        />
        <p className="text-xs text-muted-foreground">
          Imagem até 5 MB; vídeo, áudio e PDF até 16 MB.
        </p>
      </div>
      <div className="space-y-2">
        <Marca
          rotulo={
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> Enviar localização
            </span>
          }
          valor={!!bloco.localizacao}
          onMudar={(v) =>
            onMudar({
              ...bloco,
              localizacao: v ? { latitude: -9.2667, longitude: -35.3667 } : undefined,
            })
          }
        />
        {bloco.localizacao ? (
          <div className="grid grid-cols-2 gap-2">
            <Campo rotulo="Latitude">
              <Input
                inputMode="decimal"
                value={bloco.localizacao.latitude}
                onChange={(e) =>
                  onMudar({
                    ...bloco,
                    localizacao: { ...bloco.localizacao!, latitude: Number(e.target.value) || 0 },
                  })
                }
              />
            </Campo>
            <Campo rotulo="Longitude">
              <Input
                inputMode="decimal"
                value={bloco.localizacao.longitude}
                onChange={(e) =>
                  onMudar({
                    ...bloco,
                    localizacao: { ...bloco.localizacao!, longitude: Number(e.target.value) || 0 },
                  })
                }
              />
            </Campo>
            <div className="col-span-2">
              <Campo
                rotulo="Nome do lugar"
                dica="No Google Maps, toque e segure no lugar para ver a latitude e a longitude."
              >
                <Input
                  value={bloco.localizacao.nome ?? ""}
                  maxLength={120}
                  onChange={(e) =>
                    onMudar({
                      ...bloco,
                      localizacao: { ...bloco.localizacao!, nome: e.target.value || undefined },
                    })
                  }
                />
              </Campo>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}

function CamposPix({
  bloco,
  onMudar,
  pix,
  onConfigurarPix,
}: {
  bloco: BlocoDe<"pix">;
  onMudar: (b: Bloco) => void;
  pix: ConfigPix | null;
  onConfigurarPix: () => void;
}) {
  const [valorTexto, setValorTexto] = useState(
    bloco.valor.tipo === "fixo" ? (bloco.valor.centavos / 100).toFixed(2).replace(".", ",") : "",
  );
  return (
    <>
      <div className="rounded-lg border p-3 text-sm">
        {pix ? (
          <p>
            Chave: <strong>{pix.chave}</strong> ({pix.nome})
          </p>
        ) : (
          <p className="text-destructive">Cadastre a chave PIX da empresa para usar este bloco.</p>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={onConfigurarPix}
        >
          <KeyRound className="mr-2 h-4 w-4" />
          {pix ? "Alterar chave PIX" : "Cadastrar chave PIX"}
        </Button>
      </div>
      <Texto
        rotulo="Mensagem antes do PIX"
        valor={bloco.texto}
        onMudar={(texto) => onMudar({ ...bloco, texto })}
        linhas={3}
      />
      <Escolha
        rotulo="Valor"
        valor={bloco.valor.tipo}
        opcoes={[
          { valor: "aberto", rotulo: "Em aberto (o cliente digita no banco)" },
          { valor: "fixo", rotulo: "Valor fixo" },
          { valor: "variavel", rotulo: "Da resposta de uma Pergunta" },
        ]}
        onMudar={(tipo) =>
          onMudar({
            ...bloco,
            valor:
              tipo === "fixo"
                ? { tipo, centavos: centavosDeTexto(valorTexto) ?? 10000 }
                : tipo === "variavel"
                  ? { tipo, nome: "valor" }
                  : { tipo },
          })
        }
      />
      {bloco.valor.tipo === "fixo" ? (
        <Campo rotulo="Valor (R$)">
          <Input
            inputMode="decimal"
            value={valorTexto}
            placeholder="150,00"
            onChange={(e) => {
              setValorTexto(e.target.value);
              const c = centavosDeTexto(e.target.value);
              if (c) onMudar({ ...bloco, valor: { tipo: "fixo", centavos: c } });
            }}
          />
        </Campo>
      ) : bloco.valor.tipo === "variavel" ? (
        <Campo
          rotulo="Nome da resposta com o valor"
          dica="O mesmo nome usado na Pergunta (ex.: valor)."
        >
          <Input
            value={bloco.valor.nome}
            onChange={(e) =>
              onMudar({ ...bloco, valor: { tipo: "variavel", nome: nomeVariavel(e.target.value) } })
            }
          />
        </Campo>
      ) : null}
      <Campo rotulo="Descrição" dica="Opcional. Aparece para quem paga em parte dos bancos.">
        <Input
          value={bloco.descricao ?? ""}
          maxLength={40}
          onChange={(e) => onMudar({ ...bloco, descricao: e.target.value || undefined })}
        />
      </Campo>
      <div className="space-y-2">
        <span className="text-sm font-medium">Enviar</span>
        <Marca
          rotulo="QR Code (imagem)"
          valor={bloco.enviarQr}
          onMudar={(enviarQr) => onMudar({ ...bloco, enviarQr })}
        />
        <Marca
          rotulo="PIX copia e cola"
          valor={bloco.enviarCopiaECola}
          onMudar={(enviarCopiaECola) => onMudar({ ...bloco, enviarCopiaECola })}
        />
        <Marca
          rotulo="Chave PIX"
          valor={bloco.enviarChave}
          onMudar={(enviarChave) => onMudar({ ...bloco, enviarChave })}
        />
      </div>
      <Texto
        rotulo="Mensagem depois do PIX"
        dica="Opcional. Ex.: Depois de pagar, mande o comprovante aqui."
        valor={bloco.textoDepois ?? ""}
        onMudar={(t) => onMudar({ ...bloco, textoDepois: t || undefined })}
        linhas={2}
      />
      {pix ? (
        <PreviaPix
          config={pix}
          valorCentavos={bloco.valor.tipo === "fixo" ? bloco.valor.centavos : null}
          descricao={bloco.descricao}
          qr={bloco.enviarQr}
          copiaECola={bloco.enviarCopiaECola}
          chave={bloco.enviarChave}
        />
      ) : null}
      <p className="text-xs text-muted-foreground">
        O dinheiro cai direto na sua conta. O robô não confirma o pagamento: confira no app do
        banco.
      </p>
    </>
  );
}

function CamposMenu({ bloco, onMudar }: { bloco: BlocoDe<"menu">; onMudar: (b: Bloco) => void }) {
  const opcoes = bloco.opcoes;
  const mudarOpcao = (i: number, o: Partial<(typeof opcoes)[number]>) =>
    onMudar({ ...bloco, opcoes: opcoes.map((x, j) => (j === i ? { ...x, ...o } : x)) });
  const mover = (i: number, d: -1 | 1) => {
    const nova = [...opcoes];
    const [o] = nova.splice(i, 1);
    nova.splice(i + d, 0, o);
    onMudar({ ...bloco, opcoes: nova });
  };
  const novaOpcao = () => {
    const usados = new Set(opcoes.map((o) => o.id));
    let n = opcoes.length + 1;
    while (usados.has(`o${n}`)) n++;
    onMudar({
      ...bloco,
      opcoes: [...opcoes, { id: `o${n}`, rotulo: `Opção ${opcoes.length + 1}`, palavras: [] }],
    });
  };
  return (
    <>
      <Texto
        rotulo="Pergunta do menu"
        valor={bloco.texto}
        onMudar={(texto) => onMudar({ ...bloco, texto })}
        linhas={3}
      />
      <div className="space-y-2">
        <span className="text-sm font-medium">Opções</span>
        {opcoes.map((o, i) => (
          <div key={o.id} className="space-y-2 rounded-lg border p-2">
            <div className="flex items-center gap-1">
              <span className="w-5 text-center text-sm text-muted-foreground">{i + 1}</span>
              <Input
                value={o.rotulo}
                maxLength={60}
                onChange={(e) => mudarOpcao(i, { rotulo: e.target.value })}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                disabled={i === 0}
                onClick={() => mover(i, -1)}
                aria-label="Subir"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                disabled={i === opcoes.length - 1}
                onClick={() => mover(i, 1)}
                aria-label="Descer"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                disabled={opcoes.length === 1}
                onClick={() => onMudar({ ...bloco, opcoes: opcoes.filter((_, j) => j !== i) })}
                aria-label="Tirar opção"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Palavras
              rotulo="Também escolhe esta opção"
              dica="Opcional. Palavras como “preço, valor”."
              valor={o.palavras}
              onMudar={(palavras) => mudarOpcao(i, { palavras })}
            />
          </div>
        ))}
        {opcoes.length < 12 ? (
          <Button type="button" size="sm" variant="outline" onClick={novaOpcao}>
            <Plus className="mr-2 h-4 w-4" />
            Adicionar opção
          </Button>
        ) : null}
      </div>
      <Texto
        rotulo="Quando não entender"
        dica="O robô repete as opções depois desta mensagem."
        valor={bloco.textoInvalido}
        onMudar={(textoInvalido) => onMudar({ ...bloco, textoInvalido })}
        linhas={2}
      />
      <Tentativas
        valor={bloco.tentativas}
        onMudar={(tentativas) => onMudar({ ...bloco, tentativas })}
      />
    </>
  );
}

function Tentativas({ valor, onMudar }: { valor: number; onMudar: (v: number) => void }) {
  return (
    <Escolha
      rotulo="Depois de quantas respostas erradas segue o caminho “Não entendeu”"
      valor={String(valor)}
      opcoes={[1, 2, 3, 4, 5].map((n) => ({ valor: String(n), rotulo: String(n) }))}
      onMudar={(v) => onMudar(Number(v))}
    />
  );
}

function CamposPergunta({
  bloco,
  onMudar,
}: {
  bloco: BlocoDe<"pergunta">;
  onMudar: (b: Bloco) => void;
}) {
  return (
    <>
      <Texto
        rotulo="Pergunta"
        valor={bloco.texto}
        onMudar={(texto) => onMudar({ ...bloco, texto })}
        linhas={3}
      />
      <Campo
        rotulo="Guardar a resposta como"
        dica={`Use {${bloco.variavel || "nome"}} nas próximas mensagens.`}
      >
        <Input
          value={bloco.variavel}
          onChange={(e) => onMudar({ ...bloco, variavel: nomeVariavel(e.target.value) })}
        />
      </Campo>
      <Escolha
        rotulo="Tipo de resposta"
        valor={bloco.validacao}
        opcoes={VALIDACOES.map((v) => ({ valor: v, rotulo: NOMES_VALIDACAO[v] }))}
        onMudar={(validacao) => onMudar({ ...bloco, validacao })}
      />
      <Texto
        rotulo="Quando a resposta não servir"
        dica="Opcional. Há uma mensagem pronta para cada tipo."
        valor={bloco.textoInvalido ?? ""}
        onMudar={(t) => onMudar({ ...bloco, textoInvalido: t || undefined })}
        linhas={2}
      />
      <Tentativas
        valor={bloco.tentativas}
        onMudar={(tentativas) => onMudar({ ...bloco, tentativas })}
      />
    </>
  );
}

function CamposCondicao({
  bloco,
  onMudar,
}: {
  bloco: BlocoDe<"condicao">;
  onMudar: (b: Bloco) => void;
}) {
  type Regra = BlocoDe<"condicao">["regras"][number];
  const mudar = (i: number, r: Partial<Regra>) =>
    onMudar({ ...bloco, regras: bloco.regras.map((x, j) => (j === i ? { ...x, ...r } : x)) });
  const nova = () => {
    const usados = new Set(bloco.regras.map((r) => r.id));
    let n = bloco.regras.length + 1;
    while (usados.has(`r${n}`)) n++;
    onMudar({
      ...bloco,
      regras: [
        ...bloco.regras,
        { id: `r${n}`, campo: { tipo: "etiqueta" }, operador: "existe", valor: "" },
      ],
    });
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        A primeira regra que servir escolhe o caminho; se nenhuma servir, segue “Senão”.
      </p>
      {bloco.regras.map((r, i) => (
        <div key={r.id} className="space-y-2 rounded-lg border p-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Regra {i + 1}</span>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              disabled={bloco.regras.length === 1}
              onClick={() => onMudar({ ...bloco, regras: bloco.regras.filter((_, j) => j !== i) })}
              aria-label="Tirar regra"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <Escolha
            rotulo="Olhar"
            valor={r.campo.tipo}
            opcoes={[
              { valor: "variavel", rotulo: "Uma resposta guardada" },
              { valor: "etiqueta", rotulo: "As etiquetas do contato" },
              { valor: "dia_semana", rotulo: "O dia da semana" },
            ]}
            onMudar={(tipo) =>
              mudar(i, {
                campo: tipo === "variavel" ? { tipo, nome: "resposta" } : { tipo },
                operador: tipo === "dia_semana" ? "existe" : r.operador,
              })
            }
          />
          {r.campo.tipo === "variavel" ? (
            <Campo rotulo="Nome da resposta">
              <Input
                value={r.campo.nome}
                onChange={(e) =>
                  mudar(i, { campo: { tipo: "variavel", nome: nomeVariavel(e.target.value) } })
                }
              />
            </Campo>
          ) : null}
          {r.campo.tipo === "dia_semana" ? (
            <div className="flex flex-wrap gap-1">
              {DIAS.map((d, n) => {
                const dias = r.valor.split(",").filter(Boolean);
                const tem = dias.includes(String(n));
                return (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={tem ? "default" : "outline"}
                    className="h-8 px-2"
                    onClick={() =>
                      mudar(i, {
                        valor: (tem ? dias.filter((x) => x !== String(n)) : [...dias, String(n)])
                          .sort()
                          .join(","),
                      })
                    }
                  >
                    {d}
                  </Button>
                );
              })}
            </div>
          ) : (
            <>
              <Escolha
                rotulo="Condição"
                valor={r.operador}
                opcoes={OPERADORES.filter(
                  (o) => r.campo.tipo === "variavel" || !["maior", "menor"].includes(o),
                ).map((o) => ({
                  valor: o,
                  rotulo: NOMES_OPERADOR[o],
                }))}
                onMudar={(operador) => mudar(i, { operador })}
              />
              {r.operador !== "existe" && r.operador !== "nao_existe" ? (
                <Campo rotulo="Valor">
                  <Input
                    value={r.valor}
                    maxLength={200}
                    onChange={(e) => mudar(i, { valor: e.target.value })}
                  />
                </Campo>
              ) : r.campo.tipo === "etiqueta" ? (
                <Campo rotulo="Etiqueta" dica="Vazio = qualquer etiqueta.">
                  <Input
                    value={r.valor}
                    maxLength={200}
                    onChange={(e) => mudar(i, { valor: e.target.value })}
                  />
                </Campo>
              ) : null}
            </>
          )}
        </div>
      ))}
      {bloco.regras.length < 10 ? (
        <Button type="button" size="sm" variant="outline" onClick={nova}>
          <Plus className="mr-2 h-4 w-4" />
          Adicionar regra
        </Button>
      ) : null}
    </div>
  );
}

function CamposIrPara({
  bloco,
  onMudar,
  blocos,
  outros,
}: {
  bloco: BlocoDe<"ir_para">;
  onMudar: (b: Bloco) => void;
  blocos: readonly Bloco[];
  outros: readonly { id: string; nome: string }[];
}) {
  const destinos = blocos.filter((b) => b.id !== bloco.id && b.tipo !== "inicio");
  return (
    <>
      <Escolha
        rotulo="Ir para"
        valor={bloco.destino.tipo}
        opcoes={[
          { valor: "bloco", rotulo: "Outro bloco deste fluxo" },
          ...(outros.length ? [{ valor: "fluxo" as const, rotulo: "Outro fluxo" }] : []),
        ]}
        onMudar={(tipo) =>
          onMudar({
            ...bloco,
            destino:
              tipo === "fluxo"
                ? { tipo, fluxo: outros[0]?.id ?? "" }
                : { tipo: "bloco", bloco: "" },
          })
        }
      />
      {bloco.destino.tipo === "bloco" ? (
        <Escolha
          rotulo="Bloco"
          valor={bloco.destino.bloco || "_"}
          opcoes={[
            { valor: "_", rotulo: "Escolha (ou puxe a seta no desenho)" },
            ...destinos.map((b) => ({
              valor: b.id,
              rotulo: `${b.titulo?.trim() || NOMES_BLOCOS[b.tipo]} (${b.id})`,
            })),
          ]}
          onMudar={(v) =>
            onMudar({ ...bloco, destino: { tipo: "bloco", bloco: v === "_" ? "" : v } })
          }
        />
      ) : (
        <Escolha
          rotulo="Fluxo"
          valor={bloco.destino.fluxo}
          opcoes={outros.map((f) => ({ valor: f.id, rotulo: f.nome }))}
          onMudar={(fluxo) => onMudar({ ...bloco, destino: { tipo: "fluxo", fluxo } })}
        />
      )}
    </>
  );
}
