// Shared UI helpers + Bengali/English strings for IT Computer City.
import { createContext, useContext, type ReactNode } from "react";

export type Lang = "bn" | "en";
export const LangContext = createContext<Lang>("bn");
export function useLang(): Lang {
  return useContext(LangContext);
}
/** Pick Bengali or English text. */
export function useT() {
  const lang = useLang();
  return (bn: string, en: string) => (lang === "bn" ? bn : en);
}

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export function sanitizeName(name: string): string {
  return (
    (name || "design")
      .replace(/\.[^.]+$/, "")
      .replace(/[^\w\- ]+/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || "design"
  );
}

export const inputCls =
  "w-full rounded-lg border border-[var(--border)] bg-black px-3 py-2 text-[var(--text)] outline-none focus:border-[var(--accent)] placeholder:text-zinc-600";
export const labelCls = "mb-1 block text-sm font-medium text-[var(--dim)]";
export const btnCls =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-4 py-2 font-semibold text-[var(--text)] disabled:opacity-45";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--accent)] bg-[var(--accent)] px-4 py-2 font-bold text-white disabled:opacity-45";
export const btnSmall =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-1.5 text-sm font-semibold text-[var(--text)] disabled:opacity-45";
export const cardCls =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5";

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-bold sm:text-2xl">{children}</h2>
      {sub ? <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "error" | "ok" | "info"; children: ReactNode }) {
  const cls =
    kind === "error"
      ? "border-red-800 bg-red-950/60 text-red-200"
      : kind === "ok"
        ? "border-green-800 bg-green-950/60 text-green-200"
        : "border-[var(--border)] bg-[var(--surface2)] text-[var(--dim)]";
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: ReactNode;
  error?: string;
}) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-sm text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
