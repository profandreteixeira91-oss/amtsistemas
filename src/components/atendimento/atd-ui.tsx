// AMT Assist — peças comuns das telas: moldura do painel (barra lateral no computador, barra de baixo no celular),
// moldura das telas de acesso, seletor de tema, sessão/conta do usuário e aviso da assinatura.
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  CreditCard,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  QrCode,
  Sun,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import { atdMinhaConta, type ContaAtd } from "@/lib/atendimento/conta.functions";
import { cn } from "@/lib/utils";
import { SeloAmtSistemas } from "@/components/site/SeloAmtSistemas";
import { useTemaAtd, type TemaAtd } from "./tema";

export const ATD_NOME = "AMT Assist";

export function AtdMarca({ className, compacta }: { className?: string; compacta?: boolean }) {
  return (
    <Link
      to="/atendimento"
      className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", className)}
    >
      <img
        src="/brand/assist-simbolo.svg"
        alt={compacta ? ATD_NOME : ""}
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 drop-shadow-[0_3px_8px_oklch(0.35_0.08_250/0.22)]"
      />
      {compacta ? null : (
        <span className="text-base font-extrabold tracking-tight">
          <span className="text-[#003063] dark:text-white">
            A<span className="text-[#009698] dark:text-[oklch(0.74_0.12_190)]">M</span>T
          </span>{" "}
          <span className="font-semibold tracking-[0.06em] text-[#003063]/80 dark:text-white/80">
            ASSIST
          </span>
        </span>
      )}
    </Link>
  );
}

// ---------- tema ----------

const OPCOES_TEMA: { valor: TemaAtd; rotulo: string; icone: LucideIcon }[] = [
  { valor: "claro", rotulo: "Claro", icone: Sun },
  { valor: "escuro", rotulo: "Escuro", icone: Moon },
  { valor: "sistema", rotulo: "Sistema", icone: Monitor },
];

/** Três botões (claro, escuro, do sistema). `comRotulo` mostra o nome ao lado do ícone. */
export function SeletorTema({ comRotulo, className }: { comRotulo?: boolean; className?: string }) {
  const { tema, mudar } = useTemaAtd();
  return (
    <div
      role="radiogroup"
      aria-label="Tema da tela"
      className={cn("inline-flex rounded-xl border bg-muted/60 p-0.5", className)}
    >
      {OPCOES_TEMA.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={tema === o.valor}
          title={`Tema ${o.rotulo.toLowerCase()}`}
          onClick={() => mudar(o.valor)}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
            tema === o.valor && "bg-card text-foreground shadow-sm ring-1 ring-border",
          )}
        >
          <o.icone className="h-3.5 w-3.5" />
          {comRotulo ? <span>{o.rotulo}</span> : <span className="sr-only">{o.rotulo}</span>}
        </button>
      ))}
    </div>
  );
}

/** Um botão só, que alterna entre claro e escuro (para barras apertadas). */
export function BotaoTema({ className }: { className?: string }) {
  const { escuro, mudar } = useTemaAtd();
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn("rounded-xl", className)}
      onClick={() => mudar(escuro ? "claro" : "escuro")}
      aria-label={escuro ? "Usar o tema claro" : "Usar o tema escuro"}
      title={escuro ? "Tema claro" : "Tema escuro"}
    >
      {escuro ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </Button>
  );
}

// ---------- telas de acesso ----------

const DESTAQUES_ACESSO: { icone: LucideIcon; texto: string }[] = [
  { icone: Workflow, texto: "Monte as respostas do robô arrastando blocos, com modelos prontos." },
  { icone: QrCode, texto: "Envie texto, foto, vídeo, menu de opções e PIX com QR Code." },
  { icone: Inbox, texto: "Assuma a conversa quando o cliente pedir uma pessoa." },
];

/** Moldura das telas de acesso (entrar, cadastro, nova senha): painel da marca no computador e cartão do formulário. */
export function AtdMoldura({
  titulo,
  subtitulo,
  children,
  rodape,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-[oklch(0.16_0.012_262)] p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[oklch(0.78_0.16_75/0.22)] blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 right-[-6rem] h-[30rem] w-[30rem] rounded-full bg-[oklch(0.6_0.12_220/0.18)] blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(oklch(1_0_0/0.06)_1px,transparent_1px)] [background-size:22px_22px]"
        />
        <div className="relative">
          <AtdMarca className="text-white" />
        </div>
        <div className="relative mt-auto max-w-md space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[oklch(0.82_0.14_78)]">
              Atendimento no WhatsApp
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              Responda todo cliente na hora, do jeito da sua empresa.
            </h2>
          </div>
          <ul className="space-y-4">
            {DESTAQUES_ACESSO.map((d) => (
              <li key={d.texto} className="flex items-start gap-3 text-sm text-white/80">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-inset ring-white/15">
                  <d.icone className="h-4 w-4 text-[oklch(0.85_0.14_78)]" />
                </span>
                <span className="pt-1.5">{d.texto}</span>
              </li>
            ))}
          </ul>
        </div>
        <SeloAmtSistemas origem="assist-acesso" tom="escuro" className="relative mt-12 w-fit" />
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <AtdMarca className="lg:invisible" />
          <BotaoTema />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pb-10 sm:items-center sm:px-8">
          <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-[var(--shadow-elegant)] sm:p-9">
            <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
            {subtitulo ? <p className="mt-2 text-sm text-muted-foreground">{subtitulo}</p> : null}
            <div className="mt-7">{children}</div>
          </div>
        </main>
        <footer className="space-y-2 px-4 pb-6 text-center text-xs text-muted-foreground">
          {rodape ? <div>{rodape}</div> : null}
          <SeloAmtSistemas origem="assist-acesso" className="lg:hidden" />
        </footer>
      </div>
    </div>
  );
}

export function Campo({
  rotulo,
  dica,
  erro,
  children,
}: {
  rotulo: string;
  dica?: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{rotulo}</span>
      {children}
      {erro ? (
        <span className="block text-xs text-destructive">{erro}</span>
      ) : dica ? (
        <span className="block text-xs text-muted-foreground">{dica}</span>
      ) : null}
    </label>
  );
}

/**
 * Sessão do Supabase + conta do AMT Assist. `conta === null` = logado mas sem empresa cadastrada.
 * `undefined` enquanto carrega.
 */
export function useAtdSessao() {
  const { session, user, loading } = useAuth();
  const minhaConta = useServerFn(atdMinhaConta);
  const conta = useQuery({
    queryKey: ["atd-conta", user?.id],
    enabled: !!session,
    queryFn: () => minhaConta(),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  return {
    carregando: loading || (!!session && conta.isLoading),
    logado: !!session,
    user,
    conta: (session ? conta.data : null) as ContaAtd | null | undefined,
    erro: conta.error as Error | null,
    recarregar: () => conta.refetch(),
  };
}

/** Situação da assinatura em poucas palavras, para o selo do painel. */
export function situacaoDaConta(conta: ContaAtd): { texto: string; tom: "ok" | "aviso" | "grave" } {
  const { acesso } = conta;
  if (acesso.situacao === "teste") {
    return {
      texto:
        acesso.dias === 0
          ? "Teste grátis: acaba hoje"
          : `Teste grátis: ${acesso.dias} ${acesso.dias === 1 ? "dia" : "dias"}`,
      tom: acesso.dias <= 3 ? "aviso" : "ok",
    };
  }
  if (acesso.situacao === "em_dia") return { texto: "Assinatura em dia", tom: "ok" };
  if (acesso.situacao === "atrasada") return { texto: "Mensalidade atrasada", tom: "aviso" };
  if (acesso.situacao === "encerrando") return { texto: "Assinatura cancelada", tom: "aviso" };
  return { texto: "Atendimento parado", tom: "grave" };
}

export function SeloSituacao({ conta, className }: { conta: ContaAtd; className?: string }) {
  const s = situacaoDaConta(conta);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        s.tom === "ok" &&
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        s.tom === "aviso" &&
          "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
        s.tom === "grave" && "border-destructive/40 bg-destructive/10 text-destructive",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          s.tom === "ok" ? "bg-emerald-500" : s.tom === "aviso" ? "bg-amber-500" : "bg-destructive",
        )}
      />
      {s.texto}
    </span>
  );
}

/** Faixa no topo do painel: teste acabando, mensalidade atrasada ou robô parado. */
export function AvisoAssinatura({ conta }: { conta: ContaAtd }) {
  const { acesso } = conta;
  if (!acesso.aviso) return null;
  const grave = !acesso.liberado;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm",
        grave
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {acesso.aviso}{" "}
        <Link to="/atendimento/assinatura" className="font-semibold underline underline-offset-2">
          Ver a assinatura
        </Link>
      </span>
    </div>
  );
}

export function traduzirErroAuth(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed"))
    return "Confirme seu e-mail antes de entrar. Procure a mensagem na caixa de entrada (e no spam).";
  if (m.includes("user already registered") || m.includes("already been registered"))
    return "Este e-mail já tem cadastro. Entre com ele ou recupere a senha.";
  if (m.includes("password should be at least") || m.includes("weak"))
    return "A senha precisa ter pelo menos 8 caracteres, com letras e números.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (m.includes("unable to validate email") || m.includes("invalid email"))
    return "E-mail inválido.";
  return "Não deu certo agora. Tente de novo em instantes.";
}

/**
 * Portão das telas do painel: sem login vai para Entrar, sem empresa vai para o Cadastro. Só mostra o conteúdo com a
 * conta carregada.
 */
export function AtdProtegido({ children }: { children: (conta: ContaAtd) => ReactNode }) {
  const navigate = useNavigate();
  const sessao = useAtdSessao();
  useEffect(() => {
    if (sessao.carregando) return;
    if (!sessao.logado) navigate({ to: "/atendimento/entrar", replace: true });
    else if (sessao.conta === null && !sessao.erro)
      navigate({ to: "/atendimento/cadastro", replace: true });
  }, [sessao.carregando, sessao.logado, sessao.conta, sessao.erro, navigate]);

  if (sessao.erro) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <p>Não consegui carregar sua conta agora.</p>
        <Button variant="outline" onClick={() => sessao.recarregar()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (sessao.carregando || !sessao.conta) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
        <AtdMarca compacta />
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <>{children(sessao.conta)}</>;
}

// ---------- moldura do painel ----------

type Destino =
  | "/atendimento"
  | "/atendimento/fluxos"
  | "/atendimento/conversas"
  | "/atendimento/canais"
  | "/atendimento/horario"
  | "/atendimento/assinatura";

export const NAVEGACAO: { para: Destino; rotulo: string; icone: LucideIcon; curto?: string }[] = [
  { para: "/atendimento", rotulo: "Início", icone: LayoutDashboard },
  {
    para: "/atendimento/fluxos",
    rotulo: "Fluxos de atendimento",
    curto: "Fluxos",
    icone: Workflow,
  },
  { para: "/atendimento/conversas", rotulo: "Conversas", icone: Inbox },
  { para: "/atendimento/canais", rotulo: "Canais", icone: MessageCircle },
  {
    para: "/atendimento/horario",
    rotulo: "Horário de atendimento",
    curto: "Horário",
    icone: CalendarClock,
  },
  { para: "/atendimento/assinatura", rotulo: "Assinatura", icone: CreditCard },
];

/** Itens da barra de baixo no celular (o resto fica no menu "Mais"). */
const NAVEGACAO_CELULAR: Destino[] = [
  "/atendimento",
  "/atendimento/fluxos",
  "/atendimento/conversas",
  "/atendimento/canais",
];

function ItemNavegacao({ item, onIr }: { item: (typeof NAVEGACAO)[number]; onIr?: () => void }) {
  return (
    <Link
      to={item.para}
      onClick={onIr}
      activeOptions={{ exact: item.para === "/atendimento" }}
      className="group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-foreground"
    >
      <item.icone className="h-[18px] w-[18px] shrink-0 transition-colors group-data-[status=active]:text-[oklch(0.62_0.16_62)] dark:group-data-[status=active]:text-primary" />
      <span className="truncate">{item.rotulo}</span>
    </Link>
  );
}

function RodapeConta({ email }: { email: string | undefined }) {
  return (
    <div className="space-y-3">
      <SeletorTema comRotulo className="flex w-full" />
      <div className="flex items-center gap-2 rounded-xl px-1">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase text-muted-foreground">
          {email?.[0] ?? "?"}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={email}>
          {email}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0 rounded-lg"
          onClick={() => supabase.auth.signOut()}
          aria-label="Sair"
          title="Sair"
        >
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
      <SeloAmtSistemas origem="assist-painel" className="px-1" />
    </div>
  );
}

/**
 * Moldura das telas do painel: barra lateral no computador; no celular, barra de cima com o menu e barra de baixo
 * com os atalhos. `largura` "cheia" entrega a área inteira (Conversas), sem rolagem nem margens.
 */
export function AtdShell({
  children,
  largura = "media",
}: {
  children: ReactNode;
  largura?: "media" | "larga" | "cheia";
}) {
  const { conta, user } = useAtdSessao();
  const [menu, setMenu] = useState(false);
  const email = user?.email ?? undefined;

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* barra lateral (computador) */}
      <aside className="hidden w-[264px] shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="px-5 pb-4 pt-5">
          <AtdMarca />
        </div>
        {conta ? (
          <div className="mx-3 mb-3 rounded-2xl border bg-card px-3 py-3 shadow-sm">
            <p className="truncate text-sm font-semibold" title={conta.empresa.nome}>
              {conta.empresa.nome}
            </p>
            <SeloSituacao conta={conta} className="mt-2" />
          </div>
        ) : null}
        <nav aria-label="Menu do painel" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {NAVEGACAO.map((item) => (
            <ItemNavegacao key={item.para} item={item} />
          ))}
        </nav>
        <div className="border-t p-3">
          <RodapeConta email={email} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* barra de cima (celular) */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card/85 px-3 backdrop-blur-xl lg:hidden">
          <AtdMarca compacta />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            {conta?.empresa.nome ?? ATD_NOME}
          </p>
          <BotaoTema />
          <Button
            size="icon"
            variant="ghost"
            className="rounded-xl"
            onClick={() => setMenu(true)}
            aria-label="Abrir o menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </header>

        <main
          className={cn(
            "min-h-0 flex-1",
            largura === "cheia" ? "flex flex-col overflow-hidden" : "overflow-y-auto",
          )}
        >
          {largura === "cheia" ? (
            children
          ) : (
            <div
              className={cn(
                "mx-auto w-full space-y-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10",
                largura === "larga" ? "max-w-6xl" : "max-w-3xl",
              )}
            >
              {children}
            </div>
          )}
        </main>

        {/* barra de baixo (celular) */}
        <nav
          aria-label="Atalhos"
          className="grid shrink-0 grid-cols-5 border-t bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        >
          {NAVEGACAO.filter((n) => NAVEGACAO_CELULAR.includes(n.para)).map((item) => (
            <Link
              key={item.para}
              to={item.para}
              activeOptions={{ exact: item.para === "/atendimento" }}
              className="group flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground data-[status=active]:text-foreground"
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-primary/15">
                <item.icone className="h-[18px] w-[18px] group-data-[status=active]:text-[oklch(0.62_0.16_62)] dark:group-data-[status=active]:text-primary" />
              </span>
              {item.curto ?? item.rotulo}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setMenu(true)}
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground"
          >
            <span className="flex h-7 w-12 items-center justify-center rounded-full">
              <Menu className="h-[18px] w-[18px]" />
            </span>
            Mais
          </button>
        </nav>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="right" className="flex w-[86vw] max-w-xs flex-col gap-0 p-0">
          <SheetHeader className="border-b px-5 py-4 text-left">
            <SheetTitle className="flex items-center gap-2.5">
              <AtdMarca compacta />
              <span className="min-w-0 truncate">{conta?.empresa.nome ?? ATD_NOME}</span>
            </SheetTitle>
            {conta ? <SeloSituacao conta={conta} className="w-fit" /> : null}
          </SheetHeader>
          <nav aria-label="Menu do painel" className="flex-1 space-y-0.5 overflow-y-auto p-3">
            {NAVEGACAO.map((item) => (
              <ItemNavegacao key={item.para} item={item} onIr={() => setMenu(false)} />
            ))}
          </nav>
          <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <RodapeConta email={email} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Título da tela, com descrição, link de volta (telas de segundo nível) e ações à direita. */
export function CabecalhoPagina({
  titulo,
  descricao,
  voltar,
  acoes,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  voltar?: { para: Destino; rotulo: string };
  acoes?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        {voltar ? (
          <Link
            to={voltar.para}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" /> {voltar.rotulo}
          </Link>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{titulo}</h1>
        {descricao ? (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{descricao}</p>
        ) : null}
      </div>
      {acoes ? <div className="flex shrink-0 flex-wrap items-center gap-2">{acoes}</div> : null}
    </div>
  );
}

/** Cartão padrão das telas do painel. */
export function Cartao({
  children,
  className,
  titulo,
  descricao,
  acoes,
}: {
  children: ReactNode;
  className?: string;
  titulo?: ReactNode;
  descricao?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border bg-card shadow-sm", className)}>
      {titulo ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-semibold tracking-tight">{titulo}</h2>
            {descricao ? <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p> : null}
          </div>
          {acoes}
        </div>
      ) : null}
      <div className={titulo ? "p-5" : undefined}>{children}</div>
    </section>
  );
}
