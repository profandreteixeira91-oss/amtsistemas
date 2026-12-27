// AMT Atende — peças comuns das telas: moldura das telas de acesso, sessão/conta do usuário e aviso da assinatura.
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2, LogOut, MessagesSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { atdMinhaConta, type ContaAtd } from "@/lib/atendimento/conta.functions";
import { cn } from "@/lib/utils";

export const ATD_NOME = "AMT Atende";

export function AtdMarca({ className }: { className?: string }) {
  return (
    <Link
      to="/atendimento"
      className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/30">
        <MessagesSquare className="h-5 w-5 text-primary" />
      </span>
      <span>{ATD_NOME}</span>
    </Link>
  );
}

/** Moldura das telas de acesso (entrar, cadastro, nova senha): cartão centralizado, bom no celular. */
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
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto w-full max-w-5xl px-4 py-5">
        <AtdMarca />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-10 sm:items-center">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
          {subtitulo ? <p className="mt-2 text-sm text-muted-foreground">{subtitulo}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
      </main>
      {rodape ? (
        <footer className="pb-6 text-center text-xs text-muted-foreground">{rodape}</footer>
      ) : null}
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
 * Sessão do Supabase + conta do AMT Atende. `conta === null` = logado mas sem empresa cadastrada.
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

/** Faixa no topo do painel: teste acabando, mensalidade atrasada ou robô parado. */
export function AvisoAssinatura({ conta }: { conta: ContaAtd }) {
  const { acesso } = conta;
  if (!acesso.aviso) return null;
  const grave = !acesso.liberado;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
        grave
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {acesso.aviso}{" "}
        <Link to="/atendimento/assinatura" className="font-medium underline">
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
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p>Não consegui carregar sua conta agora.</p>
        <Button variant="outline" onClick={() => sessao.recarregar()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (sessao.carregando || !sessao.conta) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <>{children(sessao.conta)}</>;
}

/** Barra do topo das telas do painel. */
export function AtdTopo({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
        <AtdMarca />
        <div className="flex items-center gap-2">
          {children}
          <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}
