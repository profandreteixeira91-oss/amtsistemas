// Envio dos arquivos do fluxo para o bucket atd-midia (pasta da empresa). O banco também limita tipo e tamanho;
// a conferência (tipo e limite do WhatsApp) é a do pacote, só para dar a mensagem certa antes de subir.
import { conferirMidia, type TipoMidia } from "@amtsistemas/atendimento/midia";
import { supabase } from "@/integrations/supabase/client";

export { ACEITA_MIDIA, type TipoMidia } from "@amtsistemas/atendimento/midia";

export async function enviarMidia(
  empresaId: string,
  arquivo: File,
): Promise<{ tipo: TipoMidia; url: string; nome: string }> {
  const info = conferirMidia(arquivo);
  const caminho = `${empresaId}/${crypto.randomUUID()}.${info.ext}`;
  const { error } = await supabase.storage.from("atd-midia").upload(caminho, arquivo, {
    contentType: arquivo.type,
    upsert: false,
    cacheControl: "31536000",
  });
  if (error) throw new Error("Não consegui enviar o arquivo. Tente de novo.");
  const { data } = supabase.storage.from("atd-midia").getPublicUrl(caminho);
  return { tipo: info.tipo, url: data.publicUrl, nome: arquivo.name.slice(0, 120) };
}
