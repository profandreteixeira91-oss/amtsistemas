// Leitura do código de barras pela câmera (teste em /leitor-codigo-barras). Usa o leitor nativo do navegador
// (BarcodeDetector, Chrome do Android) e, onde ele não existe ou não lê EAN (iPhone, Firefox, computador), o mesmo
// leitor em WebAssembly (zxing-wasm), servido pelo próprio site. Tudo roda no aparelho.

export const PRODUCT_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "itf"] as const;
type ProductFormat = (typeof PRODUCT_FORMATS)[number];

export type DetectedCode = { rawValue: string; format: string };
export type Detector = { detect(source: ImageBitmapSource): Promise<DetectedCode[]> };
export type DetectorEngine = "nativo" | "webassembly";

type NativeDetectorCtor = {
  new (opts: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
};

export async function createDetector(): Promise<{ detector: Detector; engine: DetectorEngine }> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try {
      const supported = await Native.getSupportedFormats();
      if (supported.includes("ean_13")) {
        return {
          detector: new Native({ formats: PRODUCT_FORMATS.filter((f) => supported.includes(f)) }),
          engine: "nativo",
        };
      }
    } catch {
      // cai no leitor em WebAssembly
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import("barcode-detector/ponyfill"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  // Sem isto o zxing-wasm baixaria o .wasm do jsDelivr.
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? wasmUrl : prefix + path,
    },
  });
  return {
    detector: new BarcodeDetector({ formats: [...PRODUCT_FORMATS] as ProductFormat[] }),
    engine: "webassembly",
  };
}

/** Câmera traseira, em resolução boa para ler barras finas. */
export async function openBackCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "Este navegador não libera a câmera. Use o Chrome ou o Safari atualizados, pelo endereço com https.",
    );
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") {
      throw new Error(
        "A câmera foi bloqueada. Libere o acesso à câmera para este site nas permissões do navegador.",
      );
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      throw new Error("Nenhuma câmera encontrada neste aparelho.");
    }
    if (name === "NotReadableError") {
      throw new Error("A câmera está em uso por outro aplicativo. Feche-o e tente de novo.");
    }
    throw new Error("Não deu para abrir a câmera.");
  }
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}
