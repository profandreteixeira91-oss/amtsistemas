// Chave PIX da empresa (uma para todos os blocos PIX) e a prévia do que o cliente recebe.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Campo } from "@/components/atendimento/atd-ui";
import { atdSalvarPix } from "@/lib/atendimento/fluxos.functions";
import {
  ROTULO_CHAVE,
  TIPOS_CHAVE,
  formatarCentavos,
  gerarPix,
  validarConfigPix,
  type ConfigPix,
  type TipoChave,
} from "@/lib/atendimento/pix";

export function DialogoPix({
  aberto,
  onAberto,
  atual,
  onSalvo,
}: {
  aberto: boolean;
  onAberto: (v: boolean) => void;
  atual: ConfigPix | null;
  onSalvo: (c: ConfigPix | null) => void;
}) {
  const salvarPix = useServerFn(atdSalvarPix);
  const [form, setForm] = useState<ConfigPix>(
    atual ?? { tipoChave: "cnpj", chave: "", nome: "", cidade: "" },
  );
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (aberto) setForm(atual ?? { tipoChave: "cnpj", chave: "", nome: "", cidade: "" });
  }, [aberto, atual]);
  const erros = validarConfigPix(form);

  async function salvar(pix: ConfigPix | null) {
    setSalvando(true);
    try {
      const r = await salvarPix({ data: { pix } });
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      onSalvo(pix);
      onAberto(false);
      toast.success(pix ? "Chave PIX salva." : "Chave PIX apagada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não consegui salvar agora.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onAberto}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Chave PIX da empresa</DialogTitle>
          <DialogDescription>
            O robô gera o QR Code e o copia e cola direto nesta chave. O dinheiro cai na sua conta;
            confira o pagamento no app do seu banco.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!erros.length) salvar(form);
          }}
        >
          <Campo rotulo="Tipo da chave">
            <Select
              value={form.tipoChave}
              onValueChange={(v) => setForm((f) => ({ ...f, tipoChave: v as TipoChave }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_CHAVE.map((t) => (
                  <SelectItem key={t} value={t}>
                    {ROTULO_CHAVE[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo rotulo="Chave">
            <Input
              value={form.chave}
              onChange={(e) => setForm((f) => ({ ...f, chave: e.target.value }))}
            />
          </Campo>
          <Campo
            rotulo="Nome de quem recebe"
            dica="Como aparece no banco. Até 25 letras vão no QR Code."
          >
            <Input
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
            />
          </Campo>
          <Campo rotulo="Cidade">
            <Input
              value={form.cidade}
              onChange={(e) => setForm((f) => ({ ...f, cidade: e.target.value }))}
            />
          </Campo>
          {erros.length && form.chave ? (
            <p className="text-xs text-destructive">{erros[0]}</p>
          ) : null}
          <div className="flex flex-wrap justify-between gap-2">
            {atual ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={salvando}
                onClick={() => salvar(null)}
              >
                Apagar chave
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={salvando || erros.length > 0}>
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Salvar chave
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Como o cliente recebe o PIX (com valor de exemplo quando o valor vem de uma resposta). */
export function PreviaPix({
  config,
  valorCentavos,
  descricao,
  qr,
  copiaECola,
  chave,
}: {
  config: ConfigPix;
  valorCentavos: number | null;
  descricao?: string;
  qr: boolean;
  copiaECola: boolean;
  chave: boolean;
}) {
  const gerado = gerarPix(config, { valorCentavos, descricao });
  const [imagem, setImagem] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    if (gerado && qr)
      QRCode.toDataURL(gerado.copiaECola, { margin: 1, width: 220, errorCorrectionLevel: "M" })
        .then((url) => vivo && setImagem(url))
        .catch(() => vivo && setImagem(null));
    else setImagem(null);
    return () => {
      vivo = false;
    };
  }, [gerado?.copiaECola, qr]); // eslint-disable-line react-hooks/exhaustive-deps -- gerado muda junto com o copia e cola
  if (!gerado)
    return <p className="text-xs text-destructive">A chave PIX cadastrada não é válida.</p>;

  return (
    <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-xs">
      <p className="font-medium">
        Prévia {valorCentavos ? `(${formatarCentavos(valorCentavos)})` : "(valor em aberto)"}
      </p>
      {qr && imagem ? (
        <img src={imagem} alt="QR Code do PIX" className="h-40 w-40 rounded-md bg-white p-1" />
      ) : null}
      {copiaECola ? (
        <div className="flex items-start gap-2">
          <code className="line-clamp-2 flex-1 break-all text-[10px] text-muted-foreground">
            {gerado.copiaECola}
          </code>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            aria-label="Copiar o copia e cola"
            onClick={() =>
              navigator.clipboard.writeText(gerado.copiaECola).then(() => toast.success("Copiado."))
            }
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}
      {chave ? (
        <p>
          Chave ({ROTULO_CHAVE[config.tipoChave]}): <strong>{gerado.chave}</strong>
        </p>
      ) : null}
    </div>
  );
}
