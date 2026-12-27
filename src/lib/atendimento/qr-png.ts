// AMT Atende — QR Code em PNG (base64) para mandar como imagem no WhatsApp: o QR do PIX.
// Sem dependência de Node (zlib/Buffer): a matriz vem do `qrcode` (JavaScript puro) e o PNG é montado aqui, com o
// CompressionStream("deflate") que existe no Worker da Cloudflare, no Node 18+ e no navegador.
import QRCode from "qrcode";

const CRC_TABELA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABELA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function juntar(partes: Uint8Array[]): Uint8Array {
  const total = partes.reduce((s, p) => s + p.length, 0);
  const saida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    saida.set(p, i);
    i += p.length;
  }
  return saida;
}

function bloco(tipo: string, dados: Uint8Array): Uint8Array {
  const nome = new TextEncoder().encode(tipo);
  const comNome = juntar([nome, dados]);
  return juntar([u32(dados.length), comNome, u32(crc32(comNome))]);
}

async function deflate(dados: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([dados as BlobPart])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** PNG em tons de cinza do QR Code do texto, com 4 módulos de margem. Devolve os bytes. */
export async function qrPng(texto: string, escala = 8): Promise<Uint8Array> {
  const qr = QRCode.create(texto, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const margem = 4;
  const lado = (n + margem * 2) * escala;
  const linhas = new Uint8Array(lado * (lado + 1));
  for (let y = 0; y < lado; y++) {
    const base = y * (lado + 1);
    linhas[base] = 0; // filtro "nenhum"
    const my = Math.floor(y / escala) - margem;
    for (let x = 0; x < lado; x++) {
      const mx = Math.floor(x / escala) - margem;
      const escuro = mx >= 0 && my >= 0 && mx < n && my < n && qr.modules.get(my, mx);
      linhas[base + 1 + x] = escuro ? 0 : 255;
    }
  }
  const ihdr = juntar([u32(lado), u32(lado), new Uint8Array([8, 0, 0, 0, 0])]); // 8 bits, cinza
  return juntar([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    bloco("IHDR", ihdr),
    bloco("IDAT", await deflate(linhas)),
    bloco("IEND", new Uint8Array()),
  ]);
}

export async function qrPngBase64(texto: string): Promise<string> {
  return base64(await qrPng(texto));
}
