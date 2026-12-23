// IT Vector Editor — (a) Bulk Image to EPS Converter (Image Trace style),
// (b) Bulk Silhouette to EPS Bundle with drag & drop artboard arrangement.
import { useRef, useState } from "react";
import {
  autoArrange,
  epsBody,
  epsFile,
  jpgPreviewBlob,
  loadImageFile,
  newItem,
  pngBlob,
  splitSheet,
  svgFor,
  vectorize,
  zipBlob,
  type TraceSettings,
  type TracedItem,
} from "./vector";
import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  downloadBlob,
  inputCls,
  labelCls,
  sanitizeName,
  SectionTitle,
  useT,
} from "./ui";

export function VectorEditor() {
  const t = useT();
  const [tool, setTool] = useState<"bulk" | "silhouette">("bulk");
  const [items, setItems] = useState<TracedItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const [baseName, setBaseName] = useState("");
  const [view, setView] = useState<"result" | "original">("result");
  const [split, setSplit] = useState(true);
  const [gap, setGap] = useState(120);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const [s, setS] = useState<TraceSettings>({
    artW: 6000,
    artH: 4000,
    mode: "auto",
    margin: 150,
    colors: 12,
    detail: 2,
    threshold: 160,
    noise: 12,
    white: 242,
    ignoreWhite: true,
    smooth: true,
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    orig: { x: number; y: number; w: number; h: number };
  } | null>(null);

  const ready = items.filter((i) => i.paths);
  const cap = tool === "silhouette" ? 10 : 20;

  const itemName = (item: TracedItem, idx: number) => {
    if (item.name.trim()) return sanitizeName(item.name);
    if (baseName.trim())
      return `${sanitizeName(baseName)}_${String(idx + 1).padStart(2, "0")}`;
    return sanitizeName(item.fileName);
  };

  async function processAll(list: TracedItem[], settings: TraceSettings) {
    const todo = list.filter((i) => !i.paths && !i.error);
    if (!todo.length) return;
    setBusy(true);
    let done = 0;
    for (const item of todo) {
      item.status = t("ভেক্টর হচ্ছে…", "Vectorizing…");
      setItems([...list]);
      await new Promise((r) => setTimeout(r, 30));
      try {
        vectorize(item, settings);
        item.status = t("হয়ে গেছে ✓", "Done ✓");
        item.error = null;
      } catch (e) {
        item.error = e instanceof Error ? e.message : String(e);
        item.status = item.error;
      }
      done++;
      setProgress(Math.round((done / todo.length) * 100));
      setItems([...list]);
    }
    setBusy(false);
    setProgress(0);
    if (list.some((i) => i.paths && !i.layout)) autoArrange(list, settings, gap);
    setItems([...list]);
    const ok = list.filter((i) => i.paths).length;
    if (ok)
      setNotice(
        t(
          `${ok}টা ডিজাইন ভেক্টর হয়ে গেছে — EPS ডাউনলোড করো`,
          `${ok} design(s) vectorized — download the EPS`,
        ),
      );
  }

  async function addFiles(files: FileList | File[]) {
    const imgs = Array.from(files).filter((f) => /^image\//.test(f.type));
    if (!imgs.length) {
      setNotice(t("ছবির ফাইল দাও (JPG / PNG)", "Give image files (JPG / PNG)"));
      return;
    }
    const room = Math.max(0, cap - items.length);
    const take = imgs.slice(0, Math.max(room, 0));
    if (imgs.length > take.length)
      setNotice(
        t(
          `একসাথে সর্বোচ্চ ${cap}টা ছবি — প্রথম ${take.length}টা নেওয়া হলো`,
          `Max ${cap} images at once — took the first ${take.length}`,
        ),
      );
    const added: TracedItem[] = [];
    for (const file of take) {
      try {
        const loaded = await loadImageFile(file);
        if (tool === "silhouette" && split) {
          const parts = splitSheet(loaded.img, s);
          if (parts.length > 1) {
            parts.slice(0, cap).forEach((part, pi) => {
              added.push(
                newItem({
                  fileName: `${sanitizeName(file.name)}_${String(pi + 1).padStart(2, "0")}.png`,
                  source: part.canvas,
                  url: part.canvas.toDataURL("image/png"),
                  naturalWidth: part.canvas.width,
                  naturalHeight: part.canvas.height,
                  status: t("অপেক্ষা করছে…", "Waiting…"),
                }),
              );
            });
            setNotice(
              t(
                `${file.name} থেকে ${parts.length}টা silhouette কাটা হলো`,
                `Cut ${parts.length} silhouettes from ${file.name}`,
              ),
            );
            continue;
          }
        }
        added.push(
          newItem({
            fileName: file.name,
            img: loaded.img,
            url: loaded.url,
            naturalWidth: loaded.img.naturalWidth,
            naturalHeight: loaded.img.naturalHeight,
            status: t("অপেক্ষা করছে…", "Waiting…"),
          }),
        );
      } catch (e) {
        setNotice(`${file.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const next = [...items, ...added].slice(0, tool === "silhouette" && split ? 200 : cap + items.length);
    setItems(next);
    void processAll(next, s);
  }

  function reprocess() {
    const next = items.map((i) => {
      i.paths = null;
      i.error = null;
      i.layout = null;
      i.status = t("অপেক্ষা করছে…", "Waiting…");
      return i;
    });
    setItems([...next]);
    void processAll(next, s);
  }

  function downloadEps(item: TracedItem, idx: number) {
    const name = itemName(item, idx);
    downloadBlob(
      new Blob([epsFile(name, s, epsBody(item, s))], { type: "application/postscript" }),
      `${name}.eps`,
    );
  }
  async function downloadZipAll() {
    const files: { name: string; bytes: Uint8Array }[] = [];
    const enc = new TextEncoder();
    for (const item of ready) {
      const name = itemName(item, items.indexOf(item));
      files.push({ name: `${name}.eps`, bytes: enc.encode(epsFile(name, s, epsBody(item, s))) });
      const jpg = await jpgPreviewBlob(item, s);
      if (jpg) files.push({ name: `${name}.jpg`, bytes: new Uint8Array(await jpg.arrayBuffer()) });
    }
    downloadBlob(zipBlob(files), `${sanitizeName(baseName || "eps_bundle")}.zip`);
  }
  function downloadBundle() {
    const bodies = ready.map((item) => {
      if (!item.layout) autoArrange(items, s, gap);
      const L = item.layout ?? { x: 0, y: 0, w: s.artW, h: s.artH };
      return epsBody(
        item,
        s,
        { x: L.x, y: L.y, w: L.w, h: L.h, exact: true },
        itemName(item, items.indexOf(item)),
      );
    });
    const name = sanitizeName(baseName || "design_bundle");
    downloadBlob(
      new Blob([epsFile(name, s, bodies.join("\n"))], { type: "application/postscript" }),
      `${name}.eps`,
    );
    setNotice(
      t(
        `একটি EPS ফাইল তৈরি — ${ready.length}টা ডিজাইন এক আর্টবোর্ডে (${s.artW}×${s.artH}), প্রতিটা আলাদা group`,
        `One EPS created — ${ready.length} designs on one artboard (${s.artW}×${s.artH}), each a separate group`,
      ),
    );
  }

  // ---- artboard drag / resize ----
  function boardScale() {
    const el = boardRef.current;
    return el ? el.clientWidth / s.artW : 0.1;
  }
  function onPointerDown(e: React.PointerEvent, item: TracedItem, mode: "move" | "resize") {
    if (!item.layout) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(item.id);
    dragRef.current = {
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...item.layout },
    };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const item = items.find((i) => i.id === drag.id);
    if (!item || !item.bbox) return;
    const k = 1 / boardScale();
    const dx = (e.clientX - drag.startX) * k;
    const dy = (e.clientY - drag.startY) * k;
    if (drag.mode === "move") {
      item.layout = {
        ...drag.orig,
        x: Math.min(s.artW - drag.orig.w, Math.max(0, drag.orig.x + dx)),
        y: Math.min(s.artH - drag.orig.h, Math.max(0, drag.orig.y + dy)),
      };
    } else {
      const ratio = item.bbox.w / item.bbox.h;
      const w = Math.max(80, drag.orig.w + dx);
      item.layout = { ...drag.orig, w, h: w / ratio };
    }
    setItems([...items]);
  }

  const totPaths = ready.reduce((a, i) => a + i.pathCount, 0);
  const totAnchors = ready.reduce((a, i) => a + i.anchorCount, 0);
  const totColors = ready.reduce((a, i) => Math.max(a, i.colorCount), 0);
  const selected = items.find((i) => i.id === selectedId) ?? null;

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (v: number) => void,
    aria: string,
  ) => (
    <div>
      <label className={labelCls} htmlFor={aria}>
        {label}: <span className="font-bold text-[var(--accent)]">{value}</span>
      </label>
      <input
        id={aria}
        aria-label={aria}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
    </div>
  );

  return (
    <div>
      <SectionTitle
        sub={t(
          "সাদা background-এর ছবি → background সরানো → vector trace (Expand) → EPS",
          "White-background images → background removed → vector trace (Expand) → EPS",
        )}
      >
        IT Vector Editor
      </SectionTitle>

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Vector tool">
        <button
          type="button"
          role="tab"
          aria-selected={tool === "bulk"}
          className={tool === "bulk" ? btnPrimary : btnCls}
          onClick={() => setTool("bulk")}
        >
          {t("Bulk Image to EPS Converter", "Bulk Image to EPS Converter")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tool === "silhouette"}
          className={tool === "silhouette" ? btnPrimary : btnCls}
          onClick={() => setTool("silhouette")}
        >
          {t("Bulk Silhouette to EPS Bundle", "Bulk Silhouette to EPS Bundle")}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        {/* Image Trace panel */}
        <div className={cardCls}>
          <h3 className="mb-3 font-bold">Image Trace</h3>
          <div className="space-y-3">
            <div>
              <span className={labelCls}>{t("Mode", "Mode")}</span>
              <div className="flex overflow-hidden rounded-lg border border-[var(--border)]">
                {(
                  [
                    ["auto", "Auto"],
                    ["black", "Black & White"],
                    ["color", "Color"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={s.mode === m}
                    className={`flex-1 px-2 py-2 text-sm font-semibold ${
                      s.mode === m ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                    }`}
                    onClick={() => setS({ ...s, mode: m })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {slider("Threshold", s.threshold, 40, 250, (v) => setS({ ...s, threshold: v }), "Threshold")}
            {slider(t("Colors", "Colors"), s.colors, 2, 32, (v) => setS({ ...s, colors: v }), "Colors")}
            {slider(t("Noise / Paths", "Noise / Paths"), s.noise, 1, 80, (v) => setS({ ...s, noise: v }), "Noise")}
            {slider(t("White background level", "White background level"), s.white, 200, 255, (v) => setS({ ...s, white: v }), "White level")}
            <div>
              <span className={labelCls}>{t("Detail", "Detail")}</span>
              <div className="flex overflow-hidden rounded-lg border border-[var(--border)]">
                {([1, 2, 3] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={s.detail === d}
                    className={`flex-1 px-2 py-2 text-sm font-semibold ${
                      s.detail === d ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                    }`}
                    onClick={() => setS({ ...s, detail: d })}
                  >
                    {d === 1 ? t("কম", "Low") : d === 2 ? t("মাঝারি", "Medium") : t("বেশি", "High")}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                aria-label="Ignore White"
                checked={s.ignoreWhite}
                onChange={(e) => setS({ ...s, ignoreWhite: e.target.checked })}
                className="mt-1 h-5 w-5 accent-[var(--accent)]"
              />
              {t("Ignore White (সাদা অংশ বাদ)", "Ignore White")}
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                aria-label="Smooth curves"
                checked={s.smooth}
                onChange={(e) => setS({ ...s, smooth: e.target.checked })}
                className="mt-1 h-5 w-5 accent-[var(--accent)]"
              />
              {t("Smooth curves", "Smooth curves")}
            </label>
            {tool === "silhouette" ? (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label="Split silhouette sheet"
                  checked={split}
                  onChange={(e) => setSplit(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-[var(--accent)]"
                />
                {t(
                  "এক শিটের সব silhouette আলাদা করে কাটো",
                  "Split one sheet into separate silhouettes",
                )}
              </label>
            ) : null}
            <div>
              <span className={labelCls}>{t("Artboard size", "Artboard size")}</span>
              <div className="flex overflow-hidden rounded-lg border border-[var(--border)]">
                {([4000, 3000] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={s.artH === h}
                    className={`flex-1 px-2 py-2 text-sm font-semibold ${
                      s.artH === h ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                    }`}
                    onClick={() => setS({ ...s, artW: 6000, artH: h })}
                  >
                    6000×{h}
                  </button>
                ))}
              </div>
            </div>
            {slider(t("Margin", "Margin"), s.margin, 0, 600, (v) => setS({ ...s, margin: v }), "Margin")}
            <div>
              <label className={labelCls} htmlFor="vec-base-name">
                {t("ফাইলের নাম (base name)", "File name (base name)")}
              </label>
              <input
                id="vec-base-name"
                className={inputCls}
                value={baseName}
                onChange={(e) => setBaseName(e.target.value)}
                placeholder="my_design_bundle"
              />
            </div>
            <div className="rounded-lg border border-green-800 bg-green-950/50 px-3 py-2 text-sm font-semibold text-green-300">
              Expand ✓ — {t("paths expanded fill হিসেবে তৈরি", "paths are expanded fills")}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border)] pt-3 text-sm text-[var(--dim)]">
              <span>
                Paths: <b className="text-[var(--text)]">{ready.length ? totPaths : "–"}</b>
              </span>
              <span>
                Anchors: <b className="text-[var(--text)]">{ready.length ? totAnchors : "–"}</b>
              </span>
              <span>
                Colors: <b className="text-[var(--text)]">{ready.length ? totColors : "–"}</b>
              </span>
            </div>
            <button type="button" className={`${btnCls} w-full`} disabled={!items.length || busy} onClick={reprocess}>
              {t("সেটিং দিয়ে আবার Trace করো", "Re-trace with settings")}
            </button>
          </div>
        </div>

        {/* main column */}
        <div className="min-w-0">
          <div
            role="button"
            tabIndex={0}
            aria-label={t("ছবি আপলোড করো", "Upload images")}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-zinc-700 bg-[var(--surface)] px-4 py-8 text-center"
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") fileRef.current?.click();
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addFiles(e.dataTransfer.files);
            }}
          >
            <p className="text-lg font-bold">
              {tool === "silhouette"
                ? t("১০টা পর্যন্ত Black Silhouette আপলোড করো", "Upload up to 10 black silhouettes")
                : t("১০–২০টা ছবি আপলোড করো", "Upload 10–20 images")}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {t(
                "Drag & drop অথবা ক্লিক করো — JPG / PNG, সাদা background",
                "Drag & drop or click — JPG / PNG, white background",
              )}
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              aria-label={t("ছবির ফাইল বেছে নাও", "Choose image files")}
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {busy ? (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800" aria-label="Progress">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
          {notice ? (
            <p role="status" className="mt-3 text-sm text-[var(--dim)]">
              {notice}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm text-[var(--dim)]">
              {items.length
                ? t(
                    `${items.length}টা ছবি · ${ready.length}টা তৈরি · আর্টবোর্ড ${s.artW}×${s.artH}`,
                    `${items.length} images · ${ready.length} ready · artboard ${s.artW}×${s.artH}`,
                  )
                : t("কোনো ছবি নেই", "No images yet")}
            </span>
            <span className="flex-1" />
            <button type="button" className={btnSmall} onClick={() => setView(view === "result" ? "original" : "result")}>
              {view === "result" ? t("Original দেখো", "Show original") : t("Vector Preview দেখো", "Show vector preview")}
            </button>
            <button
              type="button"
              className={btnSmall}
              disabled={!items.length || busy}
              onClick={() => {
                setItems([]);
                setSelectedId(null);
                setShowBoard(false);
              }}
            >
              {t("সব মুছো", "Clear all")}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={!ready.length || busy} onClick={downloadBundle}>
              {t("একটি EPS Bundle ডাউনলোড", "Download one EPS bundle")}
            </button>
            <button type="button" className={btnCls} disabled={!ready.length || busy} onClick={() => void downloadZipAll()}>
              {t("ZIP (আলাদা EPS + JPG)", "ZIP (individual EPS + JPG)")}
            </button>
            <button
              type="button"
              className={btnCls}
              disabled={!ready.length || busy}
              onClick={() => {
                autoArrange(items, s, gap);
                setItems([...items]);
                setShowBoard(true);
              }}
            >
              {t("Artboard-এ সাজাও (Drag & Drop)", "Arrange on artboard (drag & drop)")}
            </button>
          </div>

          {showBoard && ready.length ? (
            <div className={`${cardCls} mt-4`}>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-40 flex-1">
                  {slider(t("Spacing / Gap", "Spacing / Gap"), gap, 0, 600, setGap, "Spacing")}
                </div>
                <button
                  type="button"
                  className={btnSmall}
                  onClick={() => {
                    autoArrange(items, s, gap);
                    setItems([...items]);
                  }}
                >
                  {t("Auto Arrange", "Auto arrange")}
                </button>
                <button type="button" className={btnPrimary} onClick={downloadBundle}>
                  {t("EPS Preview দেখে Export করো", "Export EPS")}
                </button>
              </div>
              <p className="mt-2 text-sm text-[var(--dim)]">
                {t(
                  "EPS Preview — প্রতিটা silhouette টেনে সরাও, কোণার handle দিয়ে resize করো। প্রতিটা আলাদা editable group থাকবে।",
                  "EPS preview — drag each silhouette, resize with the corner handle. Each stays a separate editable group.",
                )}
              </p>
              <div
                ref={boardRef}
                className="relative mt-3 w-full touch-none overflow-hidden rounded-lg bg-white"
                style={{ aspectRatio: `${s.artW} / ${s.artH}` }}
                onPointerMove={onPointerMove}
                onPointerUp={() => (dragRef.current = null)}
              >
                {ready.map((item) => {
                  if (!item.layout) return null;
                  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
                  return (
                    <div
                      key={item.id}
                      role="button"
                      aria-label={itemName(item, items.indexOf(item))}
                      className={`absolute cursor-grab ${
                        selectedId === item.id ? "outline-2 outline-[var(--accent2)]" : ""
                      }`}
                      style={{
                        left: pct(item.layout.x, s.artW),
                        top: pct(item.layout.y, s.artH),
                        width: pct(item.layout.w, s.artW),
                        height: pct(item.layout.h, s.artH),
                      }}
                      onPointerDown={(e) => onPointerDown(e, item, "move")}
                    >
                      <div
                        className="pointer-events-none h-full w-full [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: svgFor(item, s, true) }}
                      />
                      {selectedId === item.id ? (
                        <div
                          role="button"
                          aria-label={t("Resize handle", "Resize handle")}
                          className="absolute -right-2 -bottom-2 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--accent2)]"
                          onPointerDown={(e) => onPointerDown(e, item, "resize")}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {selected?.layout ? (
                <p className="mt-2 text-sm text-[var(--dim)]">
                  {itemName(selected, items.indexOf(selected))}:{" "}
                  {Math.round(selected.layout.w)}×{Math.round(selected.layout.h)} @ (
                  {Math.round(selected.layout.x)}, {Math.round(selected.layout.y)})
                </p>
              ) : null}
            </div>
          ) : null}

          {items.length ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item, idx) => (
                <div key={item.id} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                  <div className="checker grid aspect-[4/3] place-items-center p-3">
                    {item.paths && view === "result" ? (
                      <div
                        className="max-h-full max-w-full [&>svg]:max-h-56 [&>svg]:w-auto"
                        dangerouslySetInnerHTML={{ __html: svgFor(item, s, true) }}
                      />
                    ) : (
                      <img src={item.url} alt={item.fileName} className="max-h-56 max-w-full object-contain" />
                    )}
                  </div>
                  <div className="space-y-2 p-3">
                    <p
                      className={`text-sm font-bold ${
                        item.error ? "text-red-400" : item.paths ? "text-green-400" : "text-[var(--dim)]"
                      }`}
                    >
                      {item.status}
                    </p>
                    <p className="break-all text-xs text-[var(--dim)]">
                      {item.fileName} · {item.naturalWidth}×{item.naturalHeight}
                      {item.paths
                        ? ` · ${item.modeUsed === "black" ? "Silhouette" : "Colorful"} · ${item.colorCount} ${t("রঙ", "colors")} · ${item.pathCount} ${t("পাথ (expanded)", "paths (expanded)")}`
                        : ""}
                    </p>
                    <label className={labelCls} htmlFor={`name-${item.id}`}>
                      {t("এই ডিজাইনের ফাইলের নাম", "File name for this design")}
                    </label>
                    <input
                      id={`name-${item.id}`}
                      className={inputCls}
                      value={item.name}
                      placeholder={itemName(item, idx)}
                      onChange={(e) => {
                        item.name = e.target.value;
                        setItems([...items]);
                      }}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnSmall}
                        disabled={!item.paths}
                        onClick={() => downloadEps(item, idx)}
                      >
                        EPS
                      </button>
                      <button
                        type="button"
                        className={btnSmall}
                        disabled={!item.paths}
                        onClick={() =>
                          downloadBlob(
                            new Blob([svgFor(item, s, false)], { type: "image/svg+xml" }),
                            `${itemName(item, idx)}.svg`,
                          )
                        }
                      >
                        SVG
                      </button>
                      <button
                        type="button"
                        className={btnSmall}
                        disabled={!item.paths}
                        onClick={async () => {
                          const blob = await pngBlob(item, s);
                          if (blob) downloadBlob(blob, `${itemName(item, idx)}.png`);
                        }}
                      >
                        PNG
                      </button>
                      <button
                        type="button"
                        className={btnSmall}
                        aria-label={`${t("মুছো", "Remove")} ${item.fileName}`}
                        onClick={() => setItems(items.filter((i) => i.id !== item.id))}
                      >
                        {t("মুছো", "Remove")}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                [t("1. Upload Images", "1. Upload Images"), t("একসঙ্গে ১০–২০টা ছবি", "10–20 images at once")],
                [t("2. Remove Background", "2. Remove Background"), t("স্বয়ংক্রিয়ভাবে সাদা background অপসারণ", "White background removed automatically")],
                [t("3. Vector Trace", "3. Vector Trace"), t("প্রতিটি ডিজাইন Vector Path-এ (Expand)", "Each design becomes vector paths (Expand)")],
                [t("4. Export EPS", "4. Export EPS"), t("6000×4000 / 6000×3000, নিজের ফাইলের নাম", "6000×4000 / 6000×3000, your file name")],
              ].map(([h, p]) => (
                <div key={h} className={cardCls}>
                  <p className="font-bold text-[var(--accent)]">{h}</p>
                  <p className="mt-1 text-sm text-[var(--dim)]">{p}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
