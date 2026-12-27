import { useState } from "react";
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

export const Route = createFileRoute("/atendimento/nova-senha")({
  head: () => ({
    meta: [{ title: `Nova senha | ${ATD_NOME}` }, { name: "robots", content: "noindex" }],
  }),
  component: NovaSenha,
});

/** Destino do link "esqueci a senha": o Supabase abre a sessão de recuperação e aqui a pessoa grava a senha nova. */
function NovaSenha() {
  const navigate = useNavigate();
  const sessao = useAtdSessao();
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (senha.length < 8 || !/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) {
      toast.error("A senha precisa ter pelo menos 8 caracteres, com letras e números.");
      return;
    }
    if (senha !== confirma) {
      toast.error("As duas senhas não são iguais.");
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) {
      toast.error(traduzirErroAuth(error.message));
      return;
    }
    toast.success("Senha alterada.");
    navigate({ to: "/atendimento", replace: true });
  }

  if (sessao.carregando) {
    return (
      <AtdMoldura titulo="Carregando…">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
      </AtdMoldura>
    );
  }

  if (!sessao.logado) {
    return (
      <AtdMoldura
        titulo="Link expirado"
        subtitulo="O link para criar a senha nova vale por pouco tempo e só uma vez."
      >
        <Button asChild className="w-full">
          <Link to="/atendimento/entrar">Pedir outro link</Link>
        </Button>
      </AtdMoldura>
    );
  }

  return (
    <AtdMoldura titulo="Crie a senha nova" subtitulo={sessao.user?.email}>
      <form className="space-y-4" onSubmit={salvar}>
        <Campo rotulo="Senha nova" dica="Pelo menos 8 caracteres, com letras e números.">
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoFocus
          />
        </Campo>
        <Campo rotulo="Repita a senha">
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={confirma}
            onChange={(e) => setConfirma(e.target.value)}
          />
        </Campo>
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Salvar a senha
        </Button>
      </form>
    </AtdMoldura>
  );
}
