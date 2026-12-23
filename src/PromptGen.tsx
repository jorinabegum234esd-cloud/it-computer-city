// Black & White Design Prompt Generator — upload one reference image, AI
// analyzes it, ~100 English TEXT prompts in 10 categories. Text only.
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, RefreshCw, Search, Trash2, Upload, X } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { FIELDS } from "./fields";

import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  copyText,
  downloadBlob,
  errMsg,
  inputCls,
  Notice,
  SectionTitle,
  useLang,
  useT,
} from "./ui";

type Analysis = ApiResponse<typeof api, "analyzeReference">["analysis"];
interface PromptItem {
  id?: number;
  category: string;
  body: string;
}

/** Convert any picked image to a JPEG/PNG base64 payload the AI can read. */
async function fileToPayload(file: File): Promise<{ dataBase64: string; mimeType: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("ছবি পড়া যায়নি / Could not read image"));
      i.src = url;
    });
    const max = 1024;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
    cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("Canvas not available");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const dataUrl = cv.toDataURL("image/jpeg", 0.9);
    return { dataBase64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PromptGen({ token }: { token: string }) {
  const t = useT();
  const lang = useLang();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [direction, setDirection] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [runId, setRunId] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const fileRef = useRef<HTMLInputElement>(null);
  const payloadRef = useRef<{ dataBase64: string; mimeType: string } | null>(null);

  const runs = useQuery({
    queryKey: ["promptRuns", token],
    queryFn: () => api.listPromptRuns({ token }),
  });
  const deleteRun = useMutation({
    mutationFn: (id: number) => api.deletePromptRun({ token, runId: id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["promptRuns", token] });
      void queryClient.invalidateQueries({ queryKey: ["me", token] });
    },
    onError: (e) => setError(errMsg(e)),
  });

  const categories = [...new Set(prompts.map((p) => p.category))];
  const visible = prompts
    .map((p, i) => ({ ...p, n: i + 1 }))
    .filter((p) => filterCat === "all" || p.category === filterCat)
    .filter((p) => !search.trim() || p.body.toLowerCase().includes(search.trim().toLowerCase()));

  async function pickFile(f: File | null) {
    setFile(f);
    setAnalysis(null);
    setPrompts([]);
    setRunId(null);
    payloadRef.current = null;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : "");
  }

  async function analyze() {
    if (!file) {
      setError(t("আগে একটা reference image আপলোড করো।", "Upload a reference image first."));
      return;
    }
    setError("");
    setBusy(t("AI ছবিটা analyze করছে…", "AI is analyzing the image…"));
    try {
      const payload = await fileToPayload(file);
      payloadRef.current = payload;
      const res = await api.analyzeReference({
        token,
        dataBase64: payload.dataBase64,
        mimeType: payload.mimeType,
        filename: file.name,
        direction: direction.trim() || undefined,
        lang,
      });
      setAnalysis(res.analysis);
      setNotice(t("Analysis হয়ে গেছে — এখন 100 prompts বানাও।", "Analysis done — now generate 100 prompts."));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy("");
    }
  }

  async function generateAll(regenerate = false) {
    if (!analysis) return;
    setError("");
    setPrompts([]);
    setRunId(null);
    const cats = analysis.categories.slice(0, 10);
    const seed = regenerate ? Math.random().toString(36).slice(2, 8) : "";
    const collected: PromptItem[] = [];
    try {
      for (let i = 0; i < cats.length; i += 2) {
        const pair = cats.slice(i, i + 2);
        setBusy(
          t(
            `Prompts তৈরি হচ্ছে… ${collected.length}/100 (${pair.join(", ")})`,
            `Generating prompts… ${collected.length}/100 (${pair.join(", ")})`,
          ),
        );
        setProgress(Math.round((collected.length / 100) * 100));
        const res = await api.generatePromptBatch({
          token,
          analysis,
          categories: pair,
          direction: direction.trim() || undefined,
          variationSeed: seed || undefined,
        });
        for (const cat of res.categories)
          for (const body of cat.prompts) collected.push({ category: cat.name, body });
        setPrompts([...collected]);
      }
      setProgress(100);
      setBusy(t("সেভ হচ্ছে…", "Saving…"));
      const saved = await api.savePromptRun({
        token,
        title: analysis.subject.slice(0, 80),
        analysis,
        imageBase64: payloadRef.current?.dataBase64,
        imageMimeType: payloadRef.current?.mimeType,
        prompts: collected,
      });
      setRunId(saved.runId);
      void queryClient.invalidateQueries({ queryKey: ["promptRuns", token] });
      void queryClient.invalidateQueries({ queryKey: ["me", token] });
      setNotice(
        t(
          `${collected.length}টা prompt তৈরি ও সেভ হয়েছে ✓`,
          `${collected.length} prompts generated and saved ✓`,
        ),
      );
    } catch (e) {
      setError(errMsg(e));
      if (collected.length) setPrompts(collected);
    } finally {
      setBusy("");
      setProgress(0);
    }
  }

  async function loadRun(id: number) {
    setError("");
    setBusy(t("লোড হচ্ছে…", "Loading…"));
    try {
      const run = await api.getPromptRun({ token, runId: id });
      setAnalysis(run.analysis);
      setPrompts(run.prompts.map((p) => ({ id: p.id, category: p.category, body: p.body })));
      setRunId(run.id);
      setPreview(run.imageUrl ?? "");
      setFile(null);
      payloadRef.current = null;
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy("");
    }
  }

  async function regenerateOne(index: number) {
    const item = prompts[index];
    if (!item || !analysis) return;
    setBusy(t("একটা prompt আবার তৈরি হচ্ছে…", "Regenerating one prompt…"));
    try {
      const res = await api.regeneratePrompt({
        token,
        promptId: item.id,
        category: item.category,
        analysis,
        avoid: prompts
          .filter((p) => p.category === item.category)
          .slice(0, 10)
          .map((p) => p.body),
      });
      const next = [...prompts];
      next[index] = { ...item, body: res.body };
      setPrompts(next);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy("");
    }
  }

  const allText = () =>
    prompts.map((p, i) => `${i + 1}. [${p.category}] ${p.body}`).join("\n\n");
  const downloadTxt = () =>
    downloadBlob(new Blob([allText()], { type: "text/plain" }), "bw-design-prompts.txt");
  const downloadCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      "Number,Category,Prompt",
      ...prompts.map((p, i) => `${i + 1},${esc(p.category)},${esc(p.body)}`),
    ];
    downloadBlob(new Blob([rows.join("\n")], { type: "text/csv" }), "bw-design-prompts.csv");
  };

  return (
    <div>
      <SectionTitle
        sub={t(
          "Upload One Image. Discover 100 Creative Design Prompts. (শুধু TEXT prompt — ছবি তৈরি হয় না)",
          "Upload One Image. Discover 100 Creative Design Prompts. (TEXT prompts only — no images)",
        )}
      >
        Black &amp; White Design Prompt Generator
      </SectionTitle>
      {error ? (
        <div className="mb-3">
          <Notice kind="error">{error}</Notice>
        </div>
      ) : null}
      {notice ? (
        <div className="mb-3">
          <Notice kind="ok">{notice}</Notice>
        </div>
      ) : null}
      {busy ? (
        <div className="mb-3">
          <Notice kind="info">{busy}</Notice>
          {progress > 0 ? (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cardCls}>
          <div
            role="button"
            tabIndex={0}
            aria-label={t("Reference image আপলোড করো", "Upload reference image")}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-zinc-700 bg-black px-4 py-6 text-center"
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") fileRef.current?.click();
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void pickFile(f);
            }}
          >
            {preview ? (
              <img src={preview} alt={t("Reference design", "Reference design")} className="mx-auto max-h-64 rounded-lg object-contain" />
            ) : (
              <>
                <Upload className="mx-auto text-[var(--accent)]" size={32} aria-hidden />
                <p className="mt-2 font-bold">{t("Reference image দাও", "Drop a reference image")}</p>
                <p className="text-sm text-[var(--dim)]">JPG, JPEG, PNG, WEBP — {t("drag & drop অথবা ক্লিক", "drag & drop or click")}</p>
              </>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              aria-label={t("Reference image ফাইল", "Reference image file")}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void pickFile(f);
                e.target.value = "";
              }}
            />
          </div>
          {file || preview ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnSmall} onClick={() => fileRef.current?.click()}>
                {t("ছবি বদলাও", "Replace image")}
              </button>
              <button type="button" className={btnSmall} onClick={() => void pickFile(null)}>
                <X size={14} aria-hidden /> {t("ছবি সরাও", "Remove image")}
              </button>
            </div>
          ) : null}
          <label className="mt-4 block text-sm font-medium text-[var(--dim)]" htmlFor="pg-direction">
            {t("Extra direction (ঐচ্ছিক)", "Extra direction (optional)")}
          </label>
          <input
            {...FIELDS.analyzeReference.direction}
            aria-label="Extra direction"
            id="pg-direction"
            className={inputCls}
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            placeholder={t("যেমন: বেশি typography, vintage mood…", "e.g. more typography, vintage mood…")}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={btnCls} disabled={!file || !!busy} onClick={() => void analyze()}>
              {t("Analyze Image", "Analyze Image")}
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={!analysis || !!busy}
              onClick={() => void generateAll(false)}
            >
              {t("Generate 100 Prompts", "Generate 100 Prompts")}
            </button>
            {prompts.length ? (
              <button
                type="button"
                className={btnCls}
                disabled={!!busy}
                onClick={() => void generateAll(true)}
              >
                <RefreshCw size={16} aria-hidden /> {t("Regenerate All", "Regenerate All")}
              </button>
            ) : null}
          </div>
          <p className="mt-3 text-xs text-[var(--dim)]">
            {t(
              "প্রতিটা prompt-এ থাকবে: Pure black (#000000) artwork, Pure white (#FFFFFF) background, 2000 × 2000, 1:1 square.",
              "Every prompt includes: pure black (#000000) artwork, pure white (#FFFFFF) background, 2000 × 2000, 1:1 square.",
            )}
          </p>
        </div>

        <div className={cardCls}>
          <h3 className="font-bold">{t("Image Analysis Summary", "Image Analysis Summary")}</h3>
          {analysis ? (
            <dl className="mt-3 space-y-2 text-sm">
              {(
                [
                  [t("Main subject", "Main subject"), analysis.subject],
                  [t("Design style", "Design style"), analysis.designStyle],
                  [t("Typography", "Typography"), analysis.typography],
                  [t("Silhouette", "Silhouette"), analysis.silhouette],
                  [t("Shapes & symbols", "Shapes & symbols"), analysis.shapesSymbols],
                  [t("Composition", "Composition"), analysis.composition],
                  [t("Visual elements", "Visual elements"), analysis.visualElements.join(", ")],
                  [t("Artistic characteristics", "Artistic characteristics"), analysis.artisticCharacteristics],
                  [t("Theme", "Theme"), analysis.theme],
                  ...(analysis.visibleText
                    ? [[t("Visible text", "Visible text"), analysis.visibleText] as [string, string]]
                    : []),
                  [t("Keywords", "Keywords"), analysis.keywords.join(", ")],
                  [t("Categories", "Categories"), analysis.categories.join(" · ")],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="font-semibold text-[var(--dim)]">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-[var(--dim)]">
              {t(
                "ছবি আপলোড করে Analyze চাপলে AI subject, style, typography, silhouette, composition আর theme বের করে দেবে।",
                "Upload an image and tap Analyze — AI extracts subject, style, typography, silhouette, composition and theme.",
              )}
            </p>
          )}
          {runs.data?.runs.length ? (
            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <h4 className="font-bold">{t("আগের generations", "Saved generations")}</h4>
              <div className="mt-2 grid gap-2">
                {runs.data.runs.map((run) => (
                  <div key={run.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-black p-2">
                    {run.imageUrl ? (
                      <img src={run.imageUrl} alt="" className="h-11 w-11 rounded-lg object-cover" />
                    ) : null}
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => void loadRun(run.id)}
                    >
                      <span className="block truncate font-semibold">{run.title || `Run #${run.id}`}</span>
                      <span className="text-xs text-[var(--dim)]">
                        {run.promptCount} prompts · {new Date(run.createdAt).toLocaleString()}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={btnSmall}
                      aria-label={`${t("মুছো", "Delete")} ${run.title}`}
                      onClick={() => deleteRun.mutate(run.id)}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {prompts.length ? (
        <div className="mt-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">
              {prompts.length} {t("টা Prompt", "Prompts")}
              {runId ? <span className="text-sm font-normal text-[var(--dim)]"> · {t("সেভ করা আছে", "saved")}</span> : null}
            </h3>
            <span className="flex-1" />
            <button
              type="button"
              className={btnSmall}
              onClick={async () => {
                await copyText(allText());
                setNotice(t("সব prompt কপি হয়েছে ✓", "All prompts copied ✓"));
              }}
            >
              <Copy size={14} aria-hidden /> {t("Copy All", "Copy All")}
            </button>
            <button type="button" className={btnSmall} onClick={downloadTxt}>
              <Download size={14} aria-hidden /> TXT
            </button>
            <button type="button" className={btnSmall} onClick={downloadCsv}>
              <Download size={14} aria-hidden /> CSV
            </button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_240px]">
            <div className="relative">
              <Search size={16} className="absolute top-3 left-3 text-[var(--dim)]" aria-hidden />
              <input
                aria-label={t("Prompt খোঁজো", "Search prompts")}
                className={`${inputCls} pl-9`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Prompt খোঁজো…", "Search prompts…")}
              />
            </div>
            <select
              aria-label={t("Category filter", "Category filter")}
              className={inputCls}
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
            >
              <option value="all">{t("সব category", "All categories")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {visible.map((p) => (
              <article key={`${p.n}-${p.body.slice(0, 24)}`} className={cardCls}>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-white">
                    #{p.n}
                  </span>
                  <span className="text-xs font-semibold text-[var(--dim)]">{p.category}</span>
                  <span className="flex-1" />
                  <button
                    type="button"
                    className={btnSmall}
                    aria-label={`${t("কপি", "Copy")} prompt ${p.n}`}
                    onClick={async () => {
                      await copyText(p.body);
                      setNotice(t(`Prompt #${p.n} কপি হয়েছে ✓`, `Prompt #${p.n} copied ✓`));
                    }}
                  >
                    <Copy size={14} aria-hidden /> {t("Copy", "Copy")}
                  </button>
                  <button
                    type="button"
                    className={btnSmall}
                    aria-label={`${t("আবার তৈরি", "Regenerate")} prompt ${p.n}`}
                    disabled={!!busy}
                    onClick={() => void regenerateOne(p.n - 1)}
                  >
                    <RefreshCw size={14} aria-hidden />
                  </button>
                </div>
                <p className="mt-2 text-sm leading-relaxed">{p.body}</p>
              </article>
            ))}
          </div>
          {!visible.length ? (
            <p className="mt-4 text-[var(--dim)]">{t("কোনো prompt মিলল না।", "No prompts match.")}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
