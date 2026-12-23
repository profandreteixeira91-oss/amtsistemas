import { useState } from "react";
import { ArrowRight, CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { Reveal, Section, SectionHeader } from "./primitives";
import { CONTACT_EMAIL, CTA_LG, WHATSAPP_NUMBER, WHATSAPP_URL, openSiteChat } from "./site-config";

// Contato do site público: formulário (grava em contatos_leads, que vira lead no CRM por gatilho) e, se a gravação
// falhar, a mesma solicitação pronta para o WhatsApp.

export const TIPOS_PROJETO = [
  "Sistema sob medida",
  "Sistema White Label",
  "Website",
  "Software para Windows",
  "Aplicativo Android / iOS",
  "Loja virtual",
  "Automação de WhatsApp",
  "Automação / IA",
  "Outro",
] as const;

const FORM_VAZIO = {
  nome: "",
  empresa: "",
  telefone: "",
  email: "",
  tipo: "",
  necessidade: "",
};

/**
 * Seção de contato do site (formulário + WhatsApp + e-mail), com a âncora #contato. Nas páginas de serviço,
 * `tipoInicial` já escolhe o tipo de projeto e `origem` (o caminho da página) vai junto na mensagem do lead.
 */
export function ContactSection({
  tipoInicial = "",
  origem,
  titulo = "Vamos conversar sobre o seu projeto?",
}: {
  tipoInicial?: (typeof TIPOS_PROJETO)[number] | "";
  origem?: string;
  titulo?: string;
}) {
  return (
    <Section
      id="contato"
      tone="dark"
      labelledBy="contato-titulo"
      className="overflow-hidden sm:py-28"
    >
      {/* Âncora antiga, mantida para links já divulgados. */}
      <span id="formulario" aria-hidden className="absolute -top-20" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(50% 60% at 0% 100%, oklch(0.6 0.105 194 / 0.4), transparent 70%)",
        }}
      />
      <div className="relative grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-16">
        <Reveal>
          <SectionHeader
            dark
            id="contato-titulo"
            eyebrow="Contato"
            title={titulo}
            description="Conte o que você precisa. Respondemos em até 1 dia útil com os próximos passos."
          />
          <div className="mt-10 grid gap-3 sm:max-w-sm">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noreferrer"
              onClick={openSiteChat}
              className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/[0.12]"
            >
              <MessageCircle className="h-5 w-5 text-[oklch(0.82_0.09_195)]" /> Falar pelo WhatsApp
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/[0.12]"
            >
              <Mail className="h-5 w-5 text-[oklch(0.82_0.09_195)]" /> {CONTACT_EMAIL}
            </a>
          </div>
        </Reveal>
        <Reveal delay={0.08}>
          <FormularioContato tipoInicial={tipoInicial} origem={origem} />
        </Reveal>
      </div>
    </Section>
  );
}

function FormularioContato({ tipoInicial, origem }: { tipoInicial: string; origem?: string }) {
  const inicial = { ...FORM_VAZIO, tipo: tipoInicial };
  const [form, setForm] = useState(inicial);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  // Se a gravação falhar, a mesma solicitação segue pelo WhatsApp (nenhum contato se perde).
  const [whatsappReserva, setWhatsappReserva] = useState<string | null>(null);

  const campo = (nome: keyof typeof FORM_VAZIO) => ({
    value: form[nome],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [nome]: e.target.value })),
  });

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setWhatsappReserva(null);
    const mensagem = [
      form.tipo ? `Tipo de projeto: ${form.tipo}` : null,
      form.necessidade.trim(),
      origem ? `Enviado pela página ${origem}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      const { error } = await supabase.from("contatos_leads").insert({
        nome: form.nome.trim(),
        empresa: form.empresa.trim() || null,
        email: form.email.trim(),
        telefone: form.telefone.trim() || null,
        mensagem,
      });
      if (error) throw error;
      setEnviado(true);
      setForm(inicial);
      toast.success("Solicitação enviada! Vamos analisar seu projeto e entrar em contato.");
    } catch (err) {
      console.error("Erro ao enviar contato", err);
      const texto = [
        "Olá! Quero solicitar um orçamento à AMT Sistemas.",
        `Nome: ${form.nome.trim()}`,
        form.empresa.trim() ? `Empresa: ${form.empresa.trim()}` : null,
        `E-mail: ${form.email.trim()}`,
        form.telefone.trim() ? `WhatsApp: ${form.telefone.trim()}` : null,
        "",
        mensagem,
      ]
        .filter((linha) => linha !== null)
        .join("\n");
      setWhatsappReserva(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(texto)}`);
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <div
        className="rounded-3xl bg-white p-8 text-center text-foreground shadow-[var(--shadow-lift)] sm:p-10"
        role="status"
      >
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--brand-teal-soft)]">
          <CheckCircle2 className="h-7 w-7 text-[var(--brand-teal)]" />
        </span>
        <h3 className="mt-5 text-2xl font-bold text-[var(--brand-navy)]">Solicitação enviada!</h3>
        <p className="mt-3 text-muted-foreground">
          Recebemos as informações do seu projeto. Nossa equipe entra em contato em até 1 dia útil.
        </p>
        <Button variant="outline" className={`${CTA_LG} mt-7`} onClick={() => setEnviado(false)}>
          Enviar outra solicitação
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-white p-6 text-foreground shadow-[var(--shadow-lift)] sm:p-9">
      <form onSubmit={enviar} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="nome" label="Nome" obrigatorio>
            <Input
              id="nome"
              required
              maxLength={100}
              autoComplete="name"
              className="h-11"
              {...campo("nome")}
            />
          </Campo>
          <Campo id="empresa" label="Empresa">
            <Input
              id="empresa"
              maxLength={120}
              autoComplete="organization"
              className="h-11"
              {...campo("empresa")}
            />
          </Campo>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="telefone" label="WhatsApp">
            <Input
              id="telefone"
              inputMode="tel"
              maxLength={40}
              autoComplete="tel"
              placeholder="(11) 99999-9999"
              className="h-11"
              {...campo("telefone")}
            />
          </Campo>
          <Campo id="email" label="E-mail" obrigatorio>
            <Input
              id="email"
              type="email"
              required
              maxLength={200}
              autoComplete="email"
              className="h-11"
              {...campo("email")}
            />
          </Campo>
        </div>
        <Campo id="tipo" label="Tipo de projeto">
          <Select value={form.tipo} onValueChange={(v) => setForm((f) => ({ ...f, tipo: v }))}>
            <SelectTrigger id="tipo" className="h-11">
              <SelectValue placeholder="Selecione…" />
            </SelectTrigger>
            <SelectContent className="amt-site">
              {TIPOS_PROJETO.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo id="necessidade" label="Conte sobre o projeto" obrigatorio>
          <Textarea
            id="necessidade"
            required
            rows={4}
            maxLength={1500}
            placeholder="O que você precisa e qual problema quer resolver."
            {...campo("necessidade")}
          />
        </Campo>
        {whatsappReserva && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
          >
            <p className="font-semibold">Não conseguimos registrar sua solicitação agora.</p>
            <p className="mt-1">
              Envie as mesmas informações pelo WhatsApp — a mensagem já vai preenchida.
            </p>
            <Button
              asChild
              className={`${CTA_LG} mt-3 w-full bg-[#1FAF5A] text-white hover:bg-[#1a964d]`}
            >
              <a href={whatsappReserva} target="_blank" rel="noreferrer">
                <MessageCircle /> Enviar pelo WhatsApp
              </a>
            </Button>
          </div>
        )}
        <Button type="submit" disabled={enviando} className={`${CTA_LG} mt-1 w-full`}>
          {enviando ? "Enviando…" : "Solicitar orçamento"} <ArrowRight />
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Usamos seus dados apenas para responder a esta solicitação. Veja a{" "}
          <a href="/privacidade" className="underline underline-offset-2 hover:text-foreground">
            política de privacidade
          </a>
          .
        </p>
      </form>
    </div>
  );
}

function Campo({
  id,
  label,
  obrigatorio = false,
  children,
}: {
  id: string;
  label: string;
  obrigatorio?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-sm font-semibold text-[var(--brand-navy)]">
        {label}
        {obrigatorio && (
          <span className="text-[var(--brand-teal)]" aria-hidden>
            {" "}
            *
          </span>
        )}
      </Label>
      {children}
    </div>
  );
}
