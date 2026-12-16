import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Camera,
  CameraOff,
  ExternalLink,
  History,
  Loader2,
  PackageSearch,
  ScanBarcode,
  Search,
} from "lucide-react";

import { SiteShell } from "@/components/site/layout";
import { Container, Eyebrow } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cleanCode,
  gs1Country,
  isValidGtin,
  lookupProduct,
  type LookupResult,
} from "@/lib/barcode/product-lookup";
import {
  createDetector,
  openBackCamera,
  stopStream,
  type Detector,
  type DetectorEngine,
} from "@/lib/barcode/scanner";

// Teste de funcionalidade: lê o código de barras pela câmera do celular e procura o produto nas bases abertas
// (Open Food Facts e irmãs). Página fora do menu e do sitemap; nada é gravado.

export const Route = createFileRoute("/leitor-codigo-barras")({
  head: () => ({
    meta: [
      { title: "Leitor de código de barras (teste) — AMT Sistemas" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: BarcodeReaderPage,
});

type Scan = { code: string; format: string | null; result: LookupResult | null };

const FORMAT_LABEL: Record<string, string> = {
  ean_13: "EAN-13",
  ean_8: "EAN-8",
  upc_a: "UPC-A",
  upc_e: "UPC-E",
  code_128: "Code 128",
  itf: "ITF",
};

function BarcodeReaderPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<Detector | null>(null);
  const loopRef = useRef<number | null>(null);
  const lookupAbort = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [engine, setEngine] = useState<DetectorEngine | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [current, setCurrent] = useState<Scan | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<Scan[]>([]);

  const stopCamera = useCallback(() => {
    if (loopRef.current) window.clearTimeout(loopRef.current);
    loopRef.current = null;
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }, []);

  useEffect(
    () => () => {
      stopCamera();
      lookupAbort.current?.abort();
    },
    [stopCamera],
  );

  const search = useCallback(async (rawCode: string, format: string | null) => {
    const code = cleanCode(rawCode);
    if (!code) return;
    lookupAbort.current?.abort();
    const ctrl = new AbortController();
    lookupAbort.current = ctrl;
    setCurrent({ code, format, result: null });
    if (!isValidGtin(code)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await lookupProduct(code, ctrl.signal);
      const scan = { code, format, result };
      setCurrent(scan);
      setHistory((h) => [scan, ...h.filter((s) => s.code !== code)].slice(0, 10));
    } catch {
      // consulta cancelada por uma leitura mais nova
    } finally {
      if (lookupAbort.current === ctrl) setLoading(false);
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setStarting(true);
    try {
      if (!detectorRef.current) {
        const { detector, engine: e } = await createDetector();
        detectorRef.current = detector;
        setEngine(e);
      }
      const stream = await openBackCamera();
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setScanning(true);

      const tick = async () => {
        if (!streamRef.current) return;
        try {
          if (video.readyState >= 2) {
            const found = await detectorRef.current!.detect(video);
            const hit = found.find((f) => f.rawValue);
            if (hit && streamRef.current) {
              navigator.vibrate?.(80);
              stopCamera();
              void search(hit.rawValue, hit.format);
              return;
            }
          }
        } catch {
          // quadro ruim: tenta o próximo
        }
        loopRef.current = window.setTimeout(tick, 120);
      };
      void tick();
    } catch (err) {
      stopCamera();
      setCameraError(err instanceof Error ? err.message : "Não deu para abrir a câmera.");
    } finally {
      setStarting(false);
    }
  }, [search, stopCamera]);

  // No celular o resultado fica abaixo da câmera: rola até ele a cada leitura.
  const currentCode = current?.code;
  useEffect(() => {
    if (currentCode) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [currentCode]);

  const onManual = (e: React.FormEvent) => {
    e.preventDefault();
    stopCamera();
    void search(manual, null);
  };

  return (
    <SiteShell>
      <Container className="max-w-2xl py-10 sm:py-16">
        <Eyebrow>Teste de funcionalidade</Eyebrow>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--brand-navy)] sm:text-4xl">
          Leitor de código de barras
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Aponte a câmera do celular para o código de barras do produto. A leitura acontece no
          próprio aparelho e o produto é procurado nas bases abertas e gratuitas do Open Food Facts.
        </p>

        {/* Câmera */}
        <div className="mt-8 overflow-hidden rounded-2xl border bg-[oklch(0.2_0.05_258)] shadow-[var(--shadow-card)]">
          <div className="relative aspect-[4/3] w-full sm:aspect-video">
            <video
              ref={videoRef}
              playsInline
              muted
              className="absolute inset-0 h-full w-full object-cover"
            />
            {scanning ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 grid place-items-center"
              >
                <div className="relative h-[42%] w-[82%] rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                  <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-[oklch(0.75_0.13_190)]" />
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-white/85">
                <div>
                  <ScanBarcode className="mx-auto h-14 w-14 text-[oklch(0.8_0.1_190)]" />
                  <p className="mt-3 text-sm">
                    {starting
                      ? "Abrindo a câmera…"
                      : `Toque em “${current ? "Ler outro produto" : "Ler com a câmera"}” e permita o acesso à câmera.`}
                  </p>
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 bg-white p-4">
            {scanning ? (
              <Button variant="outline" onClick={stopCamera}>
                <CameraOff className="mr-2 h-4 w-4" /> Parar
              </Button>
            ) : (
              <Button
                onClick={startCamera}
                disabled={starting}
                className="bg-[var(--brand-navy)] hover:opacity-90"
              >
                {starting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="mr-2 h-4 w-4" />
                )}
                {current ? "Ler outro produto" : "Ler com a câmera"}
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              {scanning
                ? "Centralize as barras no quadro, com boa luz e sem reflexo."
                : engine
                  ? `Leitor: ${engine === "nativo" ? "nativo do navegador" : "WebAssembly (zxing)"}`
                  : null}
            </span>
          </div>
        </div>
        {cameraError ? (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {cameraError}
          </p>
        ) : null}

        {/* Digitação */}
        <form onSubmit={onManual} className="mt-5 flex gap-2">
          <Input
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ou digite o código (ex.: 7894900011517)"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            aria-label="Código de barras"
          />
          <Button type="submit" variant="outline" disabled={!cleanCode(manual)}>
            <Search className="mr-1.5 h-4 w-4" /> Buscar
          </Button>
        </form>

        {/* Resultado */}
        <div ref={resultRef} className="scroll-mt-24">
          {current ? <ResultCard scan={current} loading={loading} /> : null}
        </div>

        {history.length > 1 ? (
          <div className="mt-8">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--brand-navy)]">
              <History className="h-4 w-4" /> Lidos agora
            </h2>
            <ul className="mt-2 divide-y rounded-xl border bg-white">
              {history.map((s) => (
                <li key={s.code}>
                  <button
                    type="button"
                    onClick={() => setCurrent(s)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted/50"
                  >
                    <span className="min-w-0 truncate">
                      {s.result?.status === "found"
                        ? (s.result.product.name ?? "Produto sem nome")
                        : "Não encontrado"}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      {s.code}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
          Dados de produtos: Open Food Facts, Open Beauty Facts, Open Pet Food Facts e Open Products
          Facts, bases colaborativas sob licença ODbL. Nem todo produto brasileiro está cadastrado
          nelas. Esta página é só um teste: não grava os códigos lidos nem envia nada para a AMT
          Sistemas.
        </p>
      </Container>
    </SiteShell>
  );
}

function ResultCard({ scan, loading }: { scan: Scan; loading: boolean }) {
  const { code, format, result } = scan;
  const valid = isValidGtin(code);
  const country = valid ? gs1Country(code) : null;
  const meta = [
    format ? (FORMAT_LABEL[format] ?? format) : null,
    `código ${code}`,
    country ? `registrado no GS1 ${country === "Brasil" ? "Brasil" : `(${country})`}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className="mt-6 rounded-2xl border bg-white p-5 shadow-[var(--shadow-card)]"
      aria-live="polite"
    >
      <p className="text-xs text-muted-foreground">{meta}</p>

      {!valid ? (
        <p className="mt-3 text-sm text-[var(--brand-navy)]">
          Este código não é um código de produto (EAN/GTIN) válido, então não há o que procurar nas
          bases. Confira os números ou leia de novo.
        </p>
      ) : loading || !result ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Procurando o produto…
        </p>
      ) : result.status === "found" ? (
        <div className="mt-3 flex gap-4">
          {result.product.imageUrl ? (
            <img
              src={result.product.imageUrl}
              alt=""
              className="h-28 w-28 shrink-0 rounded-xl border bg-white object-contain"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="grid h-28 w-28 shrink-0 place-items-center rounded-xl border bg-muted/40">
              <PackageSearch className="h-8 w-8 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-snug text-[var(--brand-navy)]">
              {result.product.name ?? "Produto sem nome na base"}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {[result.product.brand, result.product.quantity].filter(Boolean).join(" · ") ||
                "Marca não informada"}
            </p>
            {result.product.categories.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.product.categories.map((c) => (
                  <span
                    key={c}
                    className="rounded-full bg-[var(--brand-teal-soft)] px-2.5 py-0.5 text-xs text-[var(--brand-navy)]"
                  >
                    {c}
                  </span>
                ))}
              </div>
            ) : null}
            {result.product.nutriScore ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Nutri-Score {result.product.nutriScore}
              </p>
            ) : null}
            <a
              href={result.product.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-teal)] hover:underline"
            >
              Ver no {result.product.sourceLabel} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      ) : result.status === "not_found" ? (
        <div className="mt-3 text-sm text-[var(--brand-navy)]">
          <p>
            O código foi lido, mas o produto ainda não está nas bases abertas. Num sistema de
            verdade, aqui o comerciante cadastraria o produto uma vez e, nas próximas leituras, ele
            já apareceria.
          </p>
          <a
            href={result.addUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-teal)] hover:underline"
          >
            Cadastrar no Open Food Facts <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      ) : (
        <p className="mt-3 text-sm text-red-700">{result.message}</p>
      )}
    </div>
  );
}
