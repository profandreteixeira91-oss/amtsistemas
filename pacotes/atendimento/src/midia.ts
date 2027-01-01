// Arquivos que um bloco de mensagem aceita (o WhatsApp limita tipo e tamanho). Função pura: quem sobe o arquivo é o
// sistema (cada um no seu armazenamento), depois de conferir aqui para dar a mensagem certa antes de subir.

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

/** Limites do WhatsApp: imagem 5 MB, vídeo e áudio 16 MB; PDF fica nos 16 MB. */
export const LIMITE_MB: Record<TipoMidia, number> = { imagem: 5, video: 16, audio: 16, documento: 16 };

/** Para o `accept` do campo de arquivo. */
export const ACEITA_MIDIA = Object.keys(TIPOS).join(",");

/** Tipo e extensão do arquivo, ou erro com a mensagem para a pessoa. */
export function conferirMidia(arquivo: { type: string; size: number }): { tipo: TipoMidia; ext: string } {
  const info = TIPOS[arquivo.type];
  if (!info) throw new Error("Formato não aceito. Use JPG, PNG, WEBP, MP4, MP3, OGG ou PDF.");
  if (arquivo.size > LIMITE_MB[info.tipo] * 1024 * 1024)
    throw new Error(`Arquivo grande demais: o limite para ${info.tipo} é ${LIMITE_MB[info.tipo]} MB.`);
  return info;
}
