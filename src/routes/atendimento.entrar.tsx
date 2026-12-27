import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ATD_NOME,
  AtdMoldura,
  Campo,
  traduzirErroAuth,
  useAtdSessao,
} from "@/components/atendimento/atd-ui";

export const Route = createFileRoute("/atendimento/entrar")({
  head: () => ({
    meta: [
      { title: `Entrar | ${ATD_NOME}` },
      {
        name: "description",
        content:
          "Acesse o painel do AMT Atende, o atendimento automático do seu WhatsApp e Instagram.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Entrar,
});

function Entrar() {
  const navigate = useNavigate();
  const sessao = useAtdSessao();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [modo, setModo] = useState<"entrar" | "recuperar">("entrar");

  useEffect(() => {
    if (sessao.carregando || !sessao.logado) return;
    navigate({ to: sessao.conta ? "/atendimento" : "/atendimento/cadastro", replace: true });
  }, [sessao.carregando, sessao.logado, sessao.conta, navigate]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    });
    setEnviando(false);
    if (error) toast.error(traduzirErroAuth(error.message));
  }

  async function recuperar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/atendimento/nova-senha`,
    });
    setEnviando(false);
    if (error) toast.error(traduzirErroAuth(error.message));
    else {
      toast.success("Se o e-mail tiver cadastro, enviamos o link para criar uma nova senha.");
      setModo("entrar");
    }
  }

  if (modo === "recuperar") {
    return (
      <AtdMoldura
        titulo="Recuperar a senha"
        subtitulo="Mandamos um link para você criar uma senha nova."
      >
        <form className="space-y-4" onSubmit={recuperar}>
          <Campo rotulo="E-mail">
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
          </Campo>
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Enviar o link
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => setModo("entrar")}
          >
            Voltar
          </Button>
        </form>
      </AtdMoldura>
    );
  }

  return (
    <AtdMoldura
      titulo="Entrar"
      subtitulo="Acesse o atendimento automático da sua empresa."
      rodape={
        <>
          Ainda não tem conta?{" "}
          <Link
            to="/atendimento/cadastro"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Teste grátis por 14 dias
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={entrar}>
        <Campo rotulo="E-mail">
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </Campo>
        <Campo rotulo="Senha">
          <Input
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </Campo>
        <Button type="submit" className="w-full" disabled={enviando || sessao.carregando}>
          {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Entrar
        </Button>
        <button
          type="button"
          className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
          onClick={() => setModo("recuperar")}
        >
          Esqueci a senha
        </button>
      </form>
    </AtdMoldura>
  );
}
