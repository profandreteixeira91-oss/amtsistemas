// Envio dos arquivos do fluxo para o bucket atd-midia (pasta da empresa). O banco também limita tipo e tamanho;
// aqui a conferência é só para dar a mensagem certa antes de subir.
import { supabase } from "@/integrations/supabase/client";

export type TipoMidia = "imagem" | "video" | "audio" | "documento";

const TIPOS: Record<string, { tipo: TipoMidia; ext: string }> = {
  "image/jpeg": { tipo: "imagem", ext: "jpg" },
  "image/png": { tipo: "imagem", ext: "png" },
  "image/webp": { tipo: "imagem", ext: "webp" },
  "video/mp4": { tipo: "video", ext: "mp4" },
  "video/3gpp": { tipo: "video", ext: "3gp" },
  "audio/mpeg": { tipo: "audio", ext: "mp3" },
  "audio/ogg": { tipo: "audio", ext: "ogg" },
  "audio/mp4": { tipo: "audio", ext: "m4a" },
  "audio/aac": { tipo: "audio", ext: "aac" },
  "application/pdf": { tipo: "documento", ext: "pdf" },
};

/** Limites do WhatsApp: imagem 5 MB, vídeo e áudio 16 MB; PDF fica nos 16 MB do bucket. */
const LIMITE_MB: Record<TipoMidia, number> = { imagem: 5, video: 16, audio: 16, documento: 16 };

export const ACEITA_MIDIA = Object.keys(TIPOS).join(",");

export async function enviarMidia(
  empresaId: string,
  arquivo: File,
): Promise<{ tipo: TipoMidia; url: string; nome: string }> {
  const info = TIPOS[arquivo.type];
  if (!info) throw new Error("Formato não aceito. Use JPG, PNG, WEBP, MP4, MP3, OGG ou PDF.");
  if (arquivo.size > LIMITE_MB[info.tipo] * 1024 * 1024)
    throw new Error(
      `Arquivo grande demais: o limite para ${info.tipo} é ${LIMITE_MB[info.tipo]} MB.`,
    );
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
