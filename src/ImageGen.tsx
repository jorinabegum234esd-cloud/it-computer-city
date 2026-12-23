// Prompt to Image Generator — enter a prompt, generate an image, gallery.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, ImagePlus, Sparkles, Trash2 } from "lucide-react";
import { api } from "./api";
import { FIELDS } from "./fields";

import {
  btnPrimary,
  btnSmall,
  cardCls,
  downloadBlob,
  errMsg,
  inputCls,
  Notice,
  SectionTitle,
  useT,
} from "./ui";

type Orientation = "square" | "landscape" | "portrait";

export function ImageGen({ token }: { token: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [orientation, setOrientation] = useState<Orientation>("square");
  const [bw, setBw] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const images = useQuery({
    queryKey: ["images", token],
    queryFn: () => api.listImages({ token }),
  });
  const generate = useMutation({
    mutationFn: () => {
      const full = bw
        ? `${prompt.trim()} Pure black (#000000) artwork on a pure white (#FFFFFF) background, 2000 × 2000 pixels, 1:1 square format. No color, no gradients, no shadows, no 3D effects.`
        : prompt.trim();
      return api.generateImage({ token, prompt: full, orientation });
    },
    onSuccess: () => {
      setNotice(t("ছবি তৈরি হয়েছে ✓", "Image generated ✓"));
      void queryClient.invalidateQueries({ queryKey: ["images", token] });
      void queryClient.invalidateQueries({ queryKey: ["me", token] });
    },
    onError: (e) => setError(errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteImage({ token, id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["images", token] });
      void queryClient.invalidateQueries({ queryKey: ["me", token] });
    },
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <div>
      <SectionTitle
        sub={t(
          "Prompt দাও, ছবি তৈরি হবে। তৈরি ছবি তোমার gallery-তে সেভ থাকবে।",
          "Enter a prompt and generate an image. Generated images stay in your gallery.",
        )}
      >
        {t("Prompt to Image Generator", "Prompt to Image Generator")}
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

      <form
        className={cardCls}
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim().length < 3) {
            setError(t("আগে একটা prompt লেখো।", "Write a prompt first."));
            return;
          }
          setError("");
          generate.mutate();
        }}
      >
        <label className="mb-1 block text-sm font-medium text-[var(--dim)]" htmlFor="img-prompt">
          {t("তোমার prompt", "Your prompt")}
        </label>
        <textarea
          {...FIELDS.generateImage.prompt}
          aria-label="Image prompt"
          id="img-prompt"
          className={`${inputCls} min-h-24`}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t(
            "যেমন: Bold black typography design saying 'Dream Big' with a rising sun silhouette…",
            "e.g. Bold black typography design saying 'Dream Big' with a rising sun silhouette…",
          )}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex overflow-hidden rounded-lg border border-[var(--border)]" role="group" aria-label="Orientation">
            {(
              [
                ["square", t("Square 1:1", "Square 1:1")],
                ["landscape", t("Landscape", "Landscape")],
                ["portrait", t("Portrait", "Portrait")],
              ] as [Orientation, string][]
            ).map(([o, label]) => (
              <button
                key={o}
                type="button"
                aria-pressed={orientation === o}
                className={`px-3 py-2 text-sm font-semibold ${
                  orientation === o ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                }`}
                onClick={() => setOrientation(o)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Black and white design spec"
              checked={bw}
              onChange={(e) => setBw(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent)]"
            />
            {t("Black & White design spec যোগ করো (2000×2000)", "Add black & white design spec (2000×2000)")}
          </label>
          <span className="flex-1" />
          <button type="submit" className={btnPrimary} disabled={generate.isPending}>
            <Sparkles size={16} aria-hidden />
            {generate.isPending ? t("ছবি তৈরি হচ্ছে…", "Generating…") : t("Generate Image", "Generate Image")}
          </button>
        </div>
      </form>

      <h3 className="mt-6 mb-3 flex items-center gap-2 text-lg font-bold">
        <ImagePlus size={20} aria-hidden /> {t("আমার Gallery", "My Gallery")}
        {images.data ? (
          <span className="text-sm font-normal text-[var(--dim)]">({images.data.images.length})</span>
        ) : null}
      </h3>
      {images.isPending ? (
        <p className="text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>
      ) : images.error ? (
        <Notice kind="error">{errMsg(images.error)}</Notice>
      ) : images.data.images.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.data.images.map((img) => (
            <article key={img.id} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
              {img.url ? (
                <img src={img.url} alt={img.prompt} className="aspect-square w-full bg-white object-contain" />
              ) : (
                <div className="grid aspect-square place-items-center text-[var(--dim)]">
                  {t("ছবি পাওয়া যাচ্ছে না", "Image unavailable")}
                </div>
              )}
              <div className="p-3">
                <p className="line-clamp-3 text-sm text-[var(--dim)]">{img.prompt}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">
                  {img.orientation} · {new Date(img.createdAt).toLocaleString()}
                </p>
                <div className="mt-2 flex gap-2">
                  {img.url ? (
                    <button
                      type="button"
                      className={btnSmall}
                      onClick={async () => {
                        try {
                          const res = await fetch(img.url ?? "");
                          downloadBlob(await res.blob(), `it-computer-city-${img.id}.png`);
                        } catch (e) {
                          setError(errMsg(e));
                        }
                      }}
                    >
                      <Download size={14} aria-hidden /> {t("ডাউনলোড", "Download")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={btnSmall}
                    aria-label={`${t("মুছো", "Delete")} image ${img.id}`}
                    onClick={() => remove.mutate(img.id)}
                  >
                    <Trash2 size={14} aria-hidden /> {t("মুছো", "Delete")}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="text-[var(--dim)]">
          {t("এখনো কোনো ছবি তৈরি হয়নি। উপরে prompt দিয়ে প্রথমটা বানাও।", "No images yet. Generate your first one above.")}
        </p>
      )}
    </div>
  );
}
