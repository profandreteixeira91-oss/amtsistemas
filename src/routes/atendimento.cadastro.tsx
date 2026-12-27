import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ATD_NOME,
  AtdMoldura,
  Campo,
  traduzirErroAuth,
  useAtdSessao,
} from "@/components/atendimento/atd-ui";
import { SEGMENTOS, UFS, atdCriarConta, type Segmento } from "@/lib/atendimento/conta.functions";
import { formatarDocumento, validarDocumento } from "@/lib/atendimento/documento";
import { DIAS_TESTE } from "@/lib/atendimento/assinatura";

export const Route = createFileRoute("/atendimento/cadastro")({
  head: () => ({
    meta: [
      { title: `Teste grátis por ${DIAS_TESTE} dias | ${ATD_NOME}` },
      {
        name: "description",
        content: "Crie o atendimento automático do WhatsApp e do Instagram da sua empresa.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Cadastro,
});

function Cadastro() {
  const navigate = useNavigate();
  const sessao = useAtdSessao();

  useEffect(() => {
    if (!sessao.carregando && sessao.conta) navigate({ to: "/atendimento", replace: true });
  }, [sessao.carregando, sessao.conta, navigate]);

  if (sessao.carregando || sessao.conta) {
    return (
      <AtdMoldura titulo="Carregando…">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
      </AtdMoldura>
    );
  }
  return sessao.logado ? <EtapaEmpresa email={sessao.user?.email ?? ""} /> : <EtapaLogin />;
}

/** 1ª etapa: cria o login (e-mail + senha). O Supabase manda o e-mail de confirmação, que volta para esta página. */
function EtapaLogin() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (senha.length < 8 || !/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) {
      toast.error("A senha precisa ter pelo menos 8 caracteres, com letras e números.");
      return;
    }
    setEnviando(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password: senha,
      options: { emailRedirectTo: `${window.location.origin}/atendimento/cadastro` },
    });
    setEnviando(false);
    if (error) {
      toast.error(traduzirErroAuth(error.message));
      return;
    }
    // Com confirmação de e-mail ligada, não vem sessão: a pessoa confirma pelo link. E-mail já cadastrado também cai
    // aqui (o Supabase não revela), então o texto serve para os dois casos.
    if (!data.session) setEnviado(true);
  }

  if (enviado) {
    return (
      <AtdMoldura titulo="Confirme seu e-mail" subtitulo={`Enviamos um link para ${email.trim()}.`}>
        <div className="space-y-4 text-sm">
          <MailCheck className="h-10 w-10 text-primary" />
          <p>
            Abra o e-mail e toque em confirmar. Você volta para cá e termina o cadastro da empresa.
          </p>
          <p className="text-muted-foreground">
            Não chegou? Procure no spam. Se o e-mail já tinha cadastro, é só entrar.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to="/atendimento/entrar">Ir para o login</Link>
          </Button>
        </div>
      </AtdMoldura>
    );
  }

  return (
    <AtdMoldura
      titulo={`Teste grátis por ${DIAS_TESTE} dias`}
      subtitulo="Monte o atendimento automático do WhatsApp e do Instagram da sua empresa. Sem cartão de crédito."
      rodape={
        <>
          Já tem conta?{" "}
          <Link
            to="/atendimento/entrar"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Entrar
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={criar}>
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
        <Campo rotulo="Senha" dica="Pelo menos 8 caracteres, com letras e números.">
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </Campo>
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Criar login
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Ao continuar, você aceita os{" "}
          <Link to="/termos" className="underline underline-offset-2">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link to="/privacidade" className="underline underline-offset-2">
            política de privacidade
          </Link>
          .
        </p>
      </form>
    </AtdMoldura>
  );
}

/** 2ª etapa: dados da empresa. Cria a empresa, a assinatura em teste e a configuração inicial. */
function EtapaEmpresa({ email }: { email: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const criarConta = useServerFn(atdCriarConta);
  const [form, setForm] = useState({
    nomeFantasia: "",
    documento: "",
    telefone: "",
    cidade: "",
    estado: "AL" as (typeof UFS)[number],
    segmento: "" as Segmento | "",
  });
  const [enviando, setEnviando] = useState(false);
  const docValido = validarDocumento(form.documento);
  const docErro =
    form.documento.replace(/\W/g, "").length >= 11 && !docValido
      ? "CPF ou CNPJ inválido."
      : undefined;

  function mudar<K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!form.segmento) {
      toast.error("Escolha o tipo do negócio.");
      return;
    }
    if (!docValido) {
      toast.error("CPF ou CNPJ inválido. Confira os números.");
      return;
    }
    setEnviando(true);
    try {
      const r = await criarConta({ data: { ...form, segmento: form.segmento } });
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["atd-conta"] });
      toast.success(`Pronto! Seu teste de ${DIAS_TESTE} dias começou.`);
      navigate({ to: "/atendimento", replace: true });
    } catch {
      toast.error("Confira os dados: algum campo ficou incompleto.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AtdMoldura
      titulo="Sua empresa"
      subtitulo={
        <>
          Logado como <strong>{email}</strong>. Falta pouco para começar o teste.
        </>
      }
      rodape={
        <button
          type="button"
          className="underline underline-offset-2"
          onClick={() => supabase.auth.signOut()}
        >
          Usar outro e-mail
        </button>
      }
    >
      <form className="space-y-4" onSubmit={enviar}>
        <Campo rotulo="Nome da empresa">
          <Input
            required
            value={form.nomeFantasia}
            onChange={(e) => mudar("nomeFantasia", e.target.value)}
            autoFocus
          />
        </Campo>
        <Campo
          rotulo="Tipo do negócio"
          dica="O modelo de atendimento pronto sai deste tipo. Você muda tudo depois."
        >
          <Select value={form.segmento} onValueChange={(v) => mudar("segmento", v as Segmento)}>
            <SelectTrigger>
              <SelectValue placeholder="Escolha" />
            </SelectTrigger>
            <SelectContent>
              {SEGMENTOS.map((s) => (
                <SelectItem key={s.valor} value={s.valor}>
                  {s.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo rotulo="CPF ou CNPJ" dica="Um teste grátis por CPF/CNPJ." erro={docErro}>
          <Input
            required
            inputMode="text"
            value={form.documento}
            onChange={(e) => mudar("documento", e.target.value)}
            onBlur={() => docValido && mudar("documento", formatarDocumento(form.documento))}
          />
        </Campo>
        <Campo
          rotulo="WhatsApp para contato"
          dica="Com DDD. Usamos só para falar com você sobre a conta."
        >
          <Input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.telefone}
            onChange={(e) => mudar("telefone", e.target.value)}
          />
        </Campo>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Campo rotulo="Cidade">
            <Input
              required
              autoComplete="address-level2"
              value={form.cidade}
              onChange={(e) => mudar("cidade", e.target.value)}
            />
          </Campo>
          <Campo rotulo="UF">
            <Select
              value={form.estado}
              onValueChange={(v) => mudar("estado", v as (typeof UFS)[number])}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UFS.map((uf) => (
                  <SelectItem key={uf} value={uf}>
                    {uf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
        </div>
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Começar o teste grátis
        </Button>
      </form>
    </AtdMoldura>
  );
}
