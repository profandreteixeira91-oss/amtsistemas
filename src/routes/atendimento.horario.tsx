import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, CopyCheck, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ATD_NOME, AtdProtegido, AtdTopo, Campo } from "@/components/atendimento/atd-ui";
import {
  DIAS_SEMANA,
  FUSOS_BRASIL,
  MAX_INTERVALOS_DIA,
  estaAberto,
  resumirGrade,
  validarGrade,
  type DiaSemana,
  type GradeHorario,
  type Intervalo,
} from "@/lib/atendimento/horario";
import { atdObterHorario, atdSalvarHorario } from "@/lib/atendimento/horario.functions";

export const Route = createFileRoute("/atendimento/horario")({
  head: () => ({
    meta: [
      { title: `Horário de atendimento | ${ATD_NOME}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <AtdProtegido>{() => <Horario />}</AtdProtegido>,
});

const ORDEM: DiaSemana[] = [1, 2, 3, 4, 5, 6, 0];
const PADRAO: Intervalo = { inicio: "08:00", fim: "18:00" };

/** Ponto de partida quando a empresa passa de "sempre aberto" para "definir horário". */
function gradeInicial(): GradeHorario {
  return {
    1: [PADRAO],
    2: [PADRAO],
    3: [PADRAO],
    4: [PADRAO],
    5: [PADRAO],
    6: [{ inicio: "08:00", fim: "12:00" }],
    0: [],
  };
}

function Horario() {
  const qc = useQueryClient();
  const obter = useServerFn(atdObterHorario);
  const salvar = useServerFn(atdSalvarHorario);
  const dados = useQuery({ queryKey: ["atd-horario"], queryFn: () => obter() });

  const [sempre, setSempre] = useState(true);
  const [grade, setGrade] = useState<GradeHorario>(gradeInicial());
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [salvando, setSalvando] = useState(false);
  const [mudou, setMudou] = useState(false);
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    if (!dados.data) return;
    const vazia = Object.keys(dados.data.horario).length === 0;
    setSempre(vazia);
    setGrade(vazia ? gradeInicial() : dados.data.horario);
    setFuso(dados.data.fuso);
    setMudou(false);
  }, [dados.data]);

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const final: GradeHorario = useMemo(() => (sempre ? {} : grade), [sempre, grade]);
  const erros = useMemo(() => validarGrade(final), [final]);
  const aberto = estaAberto(final, agora, fuso);
  const admin = dados.data?.admin ?? false;
  const todosFechados = !sempre && ORDEM.every((d) => !(grade[d] ?? []).length);

  function mudar(g: GradeHorario) {
    setGrade(g);
    setMudou(true);
  }
  function mudarDia(d: DiaSemana, lista: Intervalo[]) {
    mudar({ ...grade, [d]: lista });
  }
  function copiarParaTodos(d: DiaSemana) {
    const lista = grade[d] ?? [];
    const nova: GradeHorario = { ...grade };
    for (const x of ORDEM) if ((grade[x] ?? []).length) nova[x] = lista.map((iv) => ({ ...iv }));
    mudar(nova);
    toast.success(`Horário de ${DIAS_SEMANA[d]} copiado para os outros dias abertos.`);
  }

  async function gravar() {
    setSalvando(true);
    try {
      const r = await salvar({ data: { horario: final, fuso } });
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      setMudou(false);
      await qc.invalidateQueries({ queryKey: ["atd-horario"] });
      toast.success("Horário salvo. O robô já usa este horário.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não consegui salvar agora.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="min-h-dvh bg-background">
      <AtdTopo />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        <div>
          <Link
            to="/atendimento"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="mr-1 h-4 w-4" /> Painel
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Horário de atendimento</h1>
          <p className="text-sm text-muted-foreground">
            Quando a equipe atende. O robô responde sempre; o horário decide o caminho do bloco
            “Horário de atendimento” e a mensagem de fora do horário do bloco “Transferir”. Nas
            mensagens, use {"{horario}"} para escrever o horário por extenso.
          </p>
        </div>

        {dados.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : dados.error ? (
          <p className="text-sm text-destructive">Não consegui carregar o horário.</p>
        ) : (
          <>
            <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
              <span
                className={`h-3 w-3 rounded-full ${aberto ? "bg-emerald-500" : "bg-zinc-400"}`}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {aberto ? "Agora: dentro do horário" : "Agora: fora do horário"}
                </p>
                <p className="text-sm text-muted-foreground">{resumirGrade(final)}</p>
              </div>
            </section>

            <section className="space-y-4 rounded-2xl border bg-card p-5">
              <RadioGroup
                value={sempre ? "sempre" : "definido"}
                onValueChange={(v) => {
                  setSempre(v === "sempre");
                  setMudou(true);
                }}
                disabled={!admin}
                className="gap-3"
              >
                <label className="flex items-start gap-3">
                  <RadioGroupItem value="sempre" className="mt-0.5" />
                  <span>
                    <span className="block text-sm font-medium">Atendemos 24 horas</span>
                    <span className="block text-xs text-muted-foreground">
                      Nunca cai no caminho “fora do horário”.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-3">
                  <RadioGroupItem value="definido" className="mt-0.5" />
                  <span>
                    <span className="block text-sm font-medium">Definir os dias e horários</span>
                    <span className="block text-xs text-muted-foreground">
                      Dá para ter mais de um horário no dia (ex.: 8h às 12h e 14h às 18h).
                    </span>
                  </span>
                </label>
              </RadioGroup>

              {!sempre ? (
                <ul className="divide-y rounded-xl border">
                  {ORDEM.map((d) => {
                    const lista = grade[d] ?? [];
                    const abre = lista.length > 0;
                    return (
                      <li key={d} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start">
                        <label className="flex w-36 shrink-0 items-center gap-2 pt-1.5 text-sm font-medium capitalize">
                          <Switch
                            checked={abre}
                            disabled={!admin}
                            onCheckedChange={(v) => mudarDia(d, v ? [{ ...PADRAO }] : [])}
                            aria-label={`${DIAS_SEMANA[d]} aberto`}
                          />
                          {DIAS_SEMANA[d]}
                        </label>
                        {abre ? (
                          <div className="flex-1 space-y-2">
                            {lista.map((iv, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <Input
                                  type="time"
                                  value={iv.inicio}
                                  disabled={!admin}
                                  className="h-9 w-28"
                                  aria-label={`${DIAS_SEMANA[d]}: abre às`}
                                  onChange={(e) =>
                                    mudarDia(
                                      d,
                                      lista.map((x, j) =>
                                        j === i ? { ...x, inicio: e.target.value } : x,
                                      ),
                                    )
                                  }
                                />
                                <span className="text-sm text-muted-foreground">às</span>
                                <Input
                                  type="time"
                                  value={iv.fim}
                                  disabled={!admin}
                                  className="h-9 w-28"
                                  aria-label={`${DIAS_SEMANA[d]}: fecha às`}
                                  onChange={(e) =>
                                    mudarDia(
                                      d,
                                      lista.map((x, j) =>
                                        j === i ? { ...x, fim: e.target.value } : x,
                                      ),
                                    )
                                  }
                                />
                                {admin ? (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8"
                                    onClick={() =>
                                      mudarDia(
                                        d,
                                        lista.filter((_, j) => j !== i),
                                      )
                                    }
                                    aria-label="Tirar este horário"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                ) : null}
                              </div>
                            ))}
                            {admin ? (
                              <div className="flex flex-wrap gap-2">
                                {lista.length < MAX_INTERVALOS_DIA ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8"
                                    onClick={() =>
                                      mudarDia(d, [...lista, { inicio: "14:00", fim: "18:00" }])
                                    }
                                  >
                                    <Plus className="mr-1 h-4 w-4" /> Outro horário
                                  </Button>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8"
                                  onClick={() => copiarParaTodos(d)}
                                >
                                  <CopyCheck className="mr-1 h-4 w-4" /> Usar nos outros dias
                                  abertos
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <p className="pt-1.5 text-sm text-muted-foreground">Fechado</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {!sempre ? (
                <p className="text-xs text-muted-foreground">
                  Fecha depois da meia-noite? Coloque o fim menor que o início (ex.: 18:00 às
                  02:00).
                </p>
              ) : null}

              <Campo rotulo="Fuso horário">
                <Select
                  value={fuso}
                  disabled={!admin}
                  onValueChange={(v) => {
                    setFuso(v);
                    setMudou(true);
                  }}
                >
                  <SelectTrigger className="max-w-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FUSOS_BRASIL.map((f) => (
                      <SelectItem key={f.valor} value={f.valor}>
                        {f.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            </section>

            {erros.length ? (
              <ul className="space-y-1 text-sm text-destructive">
                {erros.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : todosFechados ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">
                Todos os dias estão fechados: o robô vai sempre seguir o caminho “fora do horário”.
              </p>
            ) : null}

            {admin ? (
              <Button onClick={gravar} disabled={salvando || erros.length > 0 || !mudou}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {mudou ? "Salvar horário" : "Horário salvo"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Só o administrador da empresa muda o horário.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
