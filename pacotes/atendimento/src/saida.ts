// AMT Assist — respostas do motor → o que o cliente recebe no canal, na ordem. Função pura, usada pelo simulador do
// editor e pelo envio do WhatsApp/Instagram, para o simulador mostrar exatamente o que vai sair.
// Menu vira texto numerado (o cliente responde com o número); o PIX vira QR (imagem que o canal gera do copia e
// cola), o copia e cola sozinho numa mensagem (fácil de copiar no celular) e a chave.
import type { Acao, Localizacao, Midia } from "./motor.ts";
import { ROTULO_CHAVE, formatarCentavos } from "./pix.ts";

export type MensagemCanal =
  | { tipo: "texto"; texto: string }
  | { tipo: "midia"; midia: Midia; legenda?: string }
  | { tipo: "localizacao"; localizacao: Localizacao }
  /** O canal gera a imagem do QR a partir do copia e cola. */
  | { tipo: "pix_qr"; copiaECola: string; legenda: string };

/** O que não vai para o cliente: só para a equipe (etiquetas/anotação) e para o estado da conversa. */
export type EventoInterno =
  | { tipo: "etiquetas"; adicionar: string[]; remover: string[]; nota?: string }
  | { tipo: "sistema"; fonte: string; dados: Record<string, string> }
  | { tipo: "transferir"; motivo: "bloco" | "tentativas" | "laco" }
  | { tipo: "encerrar" };

export type ItemSaida =
  { para: "cliente"; mensagem: MensagemCanal } | { para: "interno"; evento: EventoInterno };

export function textoDoMenu(
  texto: string,
  opcoes: readonly { numero: number; rotulo: string }[],
): string {
  const lista = opcoes.map((o) => `${o.numero}. ${o.rotulo}`).join("\n");
  return texto.trim() ? `${texto.trim()}\n\n${lista}` : lista;
}

export function paraCanal(acoes: readonly Acao[]): ItemSaida[] {
  const itens: ItemSaida[] = [];
  const cliente = (mensagem: MensagemCanal) => itens.push({ para: "cliente", mensagem });
  for (const a of acoes) {
    switch (a.tipo) {
      case "texto":
        if (a.texto.trim()) cliente({ tipo: "texto", texto: a.texto });
        break;
      case "menu":
        cliente({ tipo: "texto", texto: textoDoMenu(a.texto, a.opcoes) });
        break;
      case "midia":
        cliente({ tipo: "midia", midia: a.midia, legenda: a.legenda });
        break;
      case "localizacao":
        cliente({ tipo: "localizacao", localizacao: a.localizacao });
        break;
      case "pix": {
        const valor = a.valorCentavos ? formatarCentavos(a.valorCentavos) : null;
        if (a.enviarQr)
          cliente({
            tipo: "pix_qr",
            copiaECola: a.copiaECola,
            legenda: valor ? `QR Code do PIX: ${valor}` : "QR Code do PIX",
          });
        if (a.enviarCopiaECola) {
          cliente({
            tipo: "texto",
            texto: valor && !a.enviarQr ? `PIX copia e cola (${valor}) 👇` : "PIX copia e cola 👇",
          });
          cliente({ tipo: "texto", texto: a.copiaECola });
        }
        if (a.enviarChave) {
          const pre = valor && !a.enviarQr && !a.enviarCopiaECola ? `Valor: ${valor}\n` : "";
          cliente({
            tipo: "texto",
            texto: `${pre}Chave PIX (${ROTULO_CHAVE[a.tipoChave]}): ${a.chave}`,
          });
        }
        break;
      }
      case "etiquetas":
        itens.push({
          para: "interno",
          evento: { tipo: "etiquetas", adicionar: a.adicionar, remover: a.remover, nota: a.nota },
        });
        break;
      case "sistema":
        itens.push({ para: "interno", evento: { tipo: "sistema", fonte: a.fonte, dados: a.dados } });
        break;
      case "transferir":
        itens.push({ para: "interno", evento: { tipo: "transferir", motivo: a.motivo } });
        break;
      case "encerrar":
        itens.push({ para: "interno", evento: { tipo: "encerrar" } });
        break;
    }
  }
  return itens;
}
