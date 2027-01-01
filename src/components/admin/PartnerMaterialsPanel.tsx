import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileText, Link2, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { affiliatesCall } from "@/lib/admin/affiliates";

// Material de divulgação dos Parceiros AMT (fase 2): o que a AMT sobe aqui aparece para todos os parceiros em
// amtdojomanager.com.br/parceiro › Material, junto com os textos e as artes com QR que a própria área gera. Os dados e
// o bucket privado ficam no banco do Dojo (Edge Function amt-partners, materials.ts).

type Kind = "arquivo" | "link" | "texto";

type Material = {
  id: string;
  title: string;
  description: string | null;
  kind: Kind;
  storage_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  url: string | null;
  body: string | null;
  active: boolean;
  sort: number;
  file_url: string | null;
};

type Draft = {
  id?: string;
  title: string;
  description: string;
  kind: Kind;
  url: string;
  body: string;
  active: boolean;
  sort: string;
  storage_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
};

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf,video/mp4";
const MAX_BYTES = 50 * 1024 * 1024;
const KIND_LABEL: Record<Kind, string> = { arquivo: "Arquivo", link: "Link", texto: "Texto" };

const emptyDraft = (): Draft => ({
  title: "",
  description: "",
  kind: "arquivo",
  url: "",
  body: "",
  active: true,
  sort: "0",
  storage_path: null,
  file_name: null,
  mime_type: null,
  size_bytes: null,
});

const toDraft = (m: Material): Draft => ({
  id: m.id,
  title: m.title,
  description: m.description ?? "",
  kind: m.kind,
  url: m.url ?? "",
  body: m.body ?? "",
  active: m.active,
  sort: String(m.sort),
  storage_path: m.storage_path,
  file_name: m.file_name,
  mime_type: m.mime_type,
  size_bytes: m.size_bytes,
});

function bytes(n: number | null): string {
  if (!n) return "";
  return n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function PartnerMaterialsPanel() {
  const [items, setItems] = useState<Material[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    try {
      const data = await affiliatesCall<{ materials: Material[] }>("materials");
      setItems(data.materials);
    } catch (error) {
      setItems([]);
      setMessage({
        ok: false,
        text: error instanceof Error ? error.message : "Não foi possível carregar o material.",
      });
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function remove(m: Material) {
    if (!window.confirm(`Excluir "${m.title}"? Os parceiros deixam de ver este material.`)) return;
    try {
      await affiliatesCall("material_delete", { id: m.id });
      setMessage({ ok: true, text: "Material excluído." });
      await load();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Erro ao excluir." });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="font-semibold text-slate-950">Material de divulgação</h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Aparece para todos os parceiros na área deles (amtdojomanager.com.br/parceiro ›
            Material), abaixo dos textos e das artes com o QR de cada um, que a área já gera
            sozinha. Arquivos: JPG, PNG, WebP, PDF ou MP4 até 50 MB. Em texto, escreva{" "}
            <code className="rounded bg-slate-100 px-1">{"{link}"}</code> onde deve entrar o link do
            parceiro.
          </p>
        </div>
        {!draft ? (
          <Button onClick={() => setDraft(emptyDraft())} className="gap-2">
            <Plus className="h-4 w-4" /> Novo material
          </Button>
        ) : null}
      </div>

      {message ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${message.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}
        >
          {message.text}
        </div>
      ) : null}

      {draft ? (
        <MaterialForm
          draft={draft}
          setDraft={setDraft}
          onSaved={async (text) => {
            setDraft(null);
            setMessage({ ok: true, text });
            await load();
          }}
          onError={(text) => setMessage({ ok: false, text })}
        />
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {items === null ? (
          <div className="p-8 text-center text-sm text-slate-500">Carregando…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Nenhum material ainda. Os parceiros já têm os textos e as artes com QR gerados pela
            área.
          </div>
        ) : (
          items.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-0"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  {m.kind === "link" ? (
                    <Link2 className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-950">
                    {m.title}{" "}
                    {!m.active ? (
                      <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                        oculto
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-500">
                    {KIND_LABEL[m.kind]}
                    {m.file_name ? ` · ${m.file_name}` : ""}
                    {m.size_bytes ? ` · ${bytes(m.size_bytes)}` : ""} · ordem {m.sort}
                  </p>
                  {m.description ? (
                    <p className="mt-0.5 text-sm text-slate-600">{m.description}</p>
                  ) : null}
                </div>
              </div>
              <div className="flex gap-2">
                {m.file_url || m.url ? (
                  <Button asChild size="sm" variant="outline" className="gap-1.5">
                    <a href={m.file_url ?? m.url ?? "#"} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" /> Abrir
                    </a>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setDraft(toDraft(m))}
                >
                  <Pencil className="h-4 w-4" /> Editar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-red-700 hover:text-red-800"
                  onClick={() => void remove(m)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function MaterialForm({
  draft,
  setDraft,
  onSaved,
  onError,
}: {
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  onSaved: (text: string) => Promise<void>;
  onError: (text: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "upload" | "save">("");
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  async function upload(file: File) {
    if (!ACCEPT.split(",").includes(file.type))
      return onError("Tipo não aceito: use JPG, PNG, WebP, PDF ou MP4.");
    if (file.size > MAX_BYTES) return onError("O arquivo precisa ter até 50 MB.");
    setBusy("upload");
    try {
      const target = await affiliatesCall<{ path: string; signedUrl: string }>(
        "material_upload_url",
        {
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
        },
      );
      const res = await fetch(target.signedUrl, {
        method: "PUT",
        headers: { "content-type": file.type, "x-upsert": "false" },
        body: file,
      });
      if (!res.ok) throw new Error(`O envio do arquivo falhou (HTTP ${res.status}).`);
      setDraft({
        ...draft,
        storage_path: target.path,
        file_name: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        title: draft.title || file.name.replace(/\.[^.]+$/, ""),
      });
    } catch (error) {
      onError(error instanceof Error ? error.message : "O envio do arquivo falhou.");
    } finally {
      setBusy("");
    }
  }

  async function save() {
    setBusy("save");
    try {
      await affiliatesCall("material_save", {
        id: draft.id,
        title: draft.title,
        description: draft.description,
        kind: draft.kind,
        url: draft.url,
        body: draft.body,
        active: draft.active,
        sort: Number(draft.sort) || 0,
        storage_path: draft.storage_path,
        file_name: draft.file_name,
        mime_type: draft.mime_type,
        size_bytes: draft.size_bytes,
      });
      await onSaved(draft.id ? "Material atualizado." : "Material publicado para os parceiros.");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
      <div className="flex flex-wrap gap-2">
        {(["arquivo", "link", "texto"] as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => set("kind", k)}
            className={`rounded-full border px-3 py-1.5 text-sm ${draft.kind === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700"}`}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <label className="block text-xs font-medium text-slate-600">
          Título
          <Input
            className="mt-1 bg-white"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>
        <label className="block text-xs font-medium text-slate-600">
          Ordem
          <Input
            className="mt-1 bg-white"
            inputMode="numeric"
            value={draft.sort}
            onChange={(e) => set("sort", e.target.value.replace(/[^\d-]/g, ""))}
          />
        </label>
      </div>
      <label className="block text-xs font-medium text-slate-600">
        Descrição (opcional)
        <Input
          className="mt-1 bg-white"
          value={draft.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </label>

      {draft.kind === "arquivo" ? (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="gap-2 bg-white"
            disabled={busy !== ""}
            onClick={() => fileRef.current?.click()}
          >
            {busy === "upload" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {draft.storage_path ? "Trocar arquivo" : "Escolher arquivo"}
          </Button>
          <span className="text-sm text-slate-600">
            {draft.file_name
              ? `${draft.file_name} ${draft.size_bytes ? `(${bytes(draft.size_bytes)})` : ""}`
              : "Nenhum arquivo enviado."}
          </span>
        </div>
      ) : draft.kind === "link" ? (
        <label className="block text-xs font-medium text-slate-600">
          Link (https://)
          <Input
            className="mt-1 bg-white"
            placeholder="https://www.youtube.com/watch?v=..."
            value={draft.url}
            onChange={(e) => set("url", e.target.value)}
          />
        </label>
      ) : (
        <label className="block text-xs font-medium text-slate-600">
          Texto (use {"{link}"} para o link do parceiro)
          <Textarea
            className="mt-1 min-h-40 bg-white"
            value={draft.body}
            onChange={(e) => set("body", e.target.value)}
          />
        </label>
      )}

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={draft.active}
          onChange={(e) => set("active", e.target.checked)}
        />
        Visível para os parceiros
      </label>

      <div className="flex gap-2">
        <Button onClick={() => void save()} disabled={busy !== ""} className="gap-2">
          {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Salvar
        </Button>
        <Button
          variant="outline"
          className="bg-white"
          onClick={() => setDraft(null)}
          disabled={busy !== ""}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
