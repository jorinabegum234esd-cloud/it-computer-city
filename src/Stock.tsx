// Stock Publisher Agent — per-student platform accounts, per-platform
// package builder (VectorStock ZIP EPS+JPG, metadata files), upload-page
// links, submission tracking. Passwords are never asked for or stored.
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Package, Sparkles, Trash2, Upload } from "lucide-react";
import { api } from "./api";
import { FIELDS } from "./fields";

import { zipBlob } from "./vector";
import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  copyText,
  downloadBlob,
  errMsg,
  Field,
  inputCls,
  Notice,
  sanitizeName,
  SectionTitle,
  useT,
} from "./ui";

type PlatformId = "adobe_stock" | "vectorstock" | "shutterstock" | "freepik" | "behance";

const PLATFORMS: {
  id: PlatformId;
  name: string;
  uploadUrl: string;
  ruleBn: string;
  ruleEn: string;
}[] = [
  {
    id: "adobe_stock",
    name: "Adobe Stock",
    uploadUrl: "https://contributor.stock.adobe.com/",
    ruleBn: "EPS/JPG + title, category, 5–50 keywords. Contributor portal-এ Upload চাপো।",
    ruleEn: "EPS/JPG + title, category, 5–50 keywords. Use Upload in the contributor portal.",
  },
  {
    id: "vectorstock",
    name: "VectorStock",
    uploadUrl: "https://www.vectorstock.com/faq/recommended-upload-content-281118",
    ruleBn: "EPS (preview None) + একই নামের RGB JPG preview (কমপক্ষে 1000px), ZIP করে। Title, description, category লাগবে।",
    ruleEn: "EPS (preview None) + same-name RGB JPG preview (min 1000px) in a ZIP. Title, description, category required.",
  },
  {
    id: "shutterstock",
    name: "Shutterstock",
    uploadUrl: "https://submit.shutterstock.com/",
    ruleBn: "EPS/JPG + title, 7–50 keywords, category. Contributor dashboard থেকে Upload।",
    ruleEn: "EPS/JPG + title, 7–50 keywords, category. Upload from the contributor dashboard.",
  },
  {
    id: "freepik",
    name: "Freepik",
    uploadUrl: "https://contributor.freepik.com",
    ruleBn: "EPS + JPG preview, title ও keywords। Contributor panel থেকে upload।",
    ruleEn: "EPS + JPG preview, title and keywords. Upload from the contributor panel.",
  },
  {
    id: "behance",
    name: "Behance",
    uploadUrl: "https://www.behance.net",
    ruleBn: "Portfolio project: cover image + title, creative field, tags, description।",
    ruleEn: "Portfolio project: cover image + title, creative field, tags, description.",
  },
];

export function Stock({ token }: { token: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [accounts, setAccounts] = useState<Record<string, { username: string; profileUrl: string }>>({});
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [keywords, setKeywords] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<PlatformId[]>(["vectorstock", "adobe_stock"]);
  const [epsFile, setEpsFile] = useState<File | null>(null);
  const [jpgFile, setJpgFile] = useState<File | null>(null);
  const epsRef = useRef<HTMLInputElement>(null);
  const jpgRef = useRef<HTMLInputElement>(null);

  const stock = useQuery({ queryKey: ["stock", token], queryFn: () => api.getStock({ token }) });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["stock", token] });
    void queryClient.invalidateQueries({ queryKey: ["me", token] });
  };
  const saveAccount = useMutation({
    mutationFn: (p: PlatformId) =>
      api.savePlatformAccount({
        token,
        platform: p,
        username: accounts[p]?.username ?? "",
        profileUrl: accounts[p]?.profileUrl ?? "",
      }),
    onSuccess: () => {
      invalidate();
      setNotice(t("অ্যাকাউন্ট সেভ হয়েছে ✓ (password সেভ করা হয় না)", "Account saved ✓ (no password stored)"));
    },
    onError: (e) => setError(errMsg(e)),
  });
  const savePackage = useMutation({
    mutationFn: () =>
      api.saveStockPackage({ token, title, description, keywords, category, platforms: selected }),
    onSuccess: () => {
      invalidate();
      setNotice(t("Package সেভ হয়েছে ✓", "Package saved ✓"));
    },
    onError: (e) => setError(errMsg(e)),
  });
  const updateStatus = useMutation({
    mutationFn: (args: { id: number; status: "prepared" | "submitted" | "approved" | "rejected" }) =>
      api.updateStockStatus({ token, ...args }),
    onSuccess: invalidate,
    onError: (e) => setError(errMsg(e)),
  });
  const deletePackage = useMutation({
    mutationFn: (id: number) => api.deleteStockPackage({ token, id }),
    onSuccess: invalidate,
    onError: (e) => setError(errMsg(e)),
  });
  const suggest = useMutation({
    mutationFn: async () => {
      if (!jpgFile) throw new Error(t("আগে JPG/PNG preview ছবি দাও।", "Add a JPG/PNG preview image first."));
      const url = URL.createObjectURL(jpgFile);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error("ছবি পড়া যায়নি"));
          i.src = url;
        });
        const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
        cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = cv.getContext("2d");
        if (!ctx) throw new Error("Canvas not available");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        const dataBase64 = cv.toDataURL("image/jpeg", 0.9).split(",")[1] ?? "";
        return api.suggestStockMetadata({
          token,
          dataBase64,
          mimeType: "image/jpeg",
          hint: title,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    onSuccess: (res) => {
      setTitle(res.title);
      setDescription(res.description);
      setKeywords(res.keywords.join(", "));
      setCategory(res.category);
      setNotice(t("AI metadata সাজিয়ে দিয়েছে — দেখে এডিট করে নাও ✓", "AI drafted metadata — review and edit ✓"));
    },
    onError: (e) => setError(errMsg(e)),
  });

  const base = sanitizeName(title || "design");
  const metadataText = (platformName: string) =>
    [
      `Platform: ${platformName}`,
      `Title: ${title}`,
      `Description: ${description}`,
      `Keywords: ${keywords}`,
      `Category: ${category}`,
      `Files: ${base}.eps, ${base}.jpg`,
    ].join("\n");

  async function buildPackage(platform: (typeof PLATFORMS)[number]) {
    setError("");
    const enc = new TextEncoder();
    const files: { name: string; bytes: Uint8Array }[] = [];
    if (platform.id === "behance") {
      if (jpgFile)
        files.push({ name: `${base}.jpg`, bytes: new Uint8Array(await jpgFile.arrayBuffer()) });
      files.push({ name: `${base}-behance.txt`, bytes: enc.encode(metadataText(platform.name)) });
    } else {
      if (!epsFile) {
        setError(t("আগে EPS ফাইল দাও (Vector Editor থেকে বানাতে পারো)।", "Add the EPS file first (make it in the Vector Editor)."));
        return;
      }
      files.push({ name: `${base}.eps`, bytes: new Uint8Array(await epsFile.arrayBuffer()) });
      if (jpgFile)
        files.push({ name: `${base}.jpg`, bytes: new Uint8Array(await jpgFile.arrayBuffer()) });
      else if (platform.id === "vectorstock") {
        setError(
          t(
            "VectorStock-এর জন্য একই design-এর JPG preview লাগবেই।",
            "VectorStock requires a JPG preview of the same design.",
          ),
        );
        return;
      }
      if (platform.id !== "vectorstock")
        files.push({ name: `${base}-metadata.txt`, bytes: enc.encode(metadataText(platform.name)) });
    }
    downloadBlob(zipBlob(files), `${base}-${platform.id}.zip`);
    setNotice(
      t(
        `${platform.name} package তৈরি — ZIP ডাউনলোড হলো। এবার upload page খুলে submit করো।`,
        `${platform.name} package ready — ZIP downloaded. Now open the upload page and submit.`,
      ),
    );
  }

  const savedAccounts = new Map((stock.data?.accounts ?? []).map((a) => [a.platform, a]));

  return (
    <div>
      <SectionTitle
        sub={t(
          "প্রতিটা student-এর নিজের platform account অনুযায়ী package তৈরি — Adobe Stock, VectorStock, Shutterstock, Freepik, Behance।",
          "Packages prepared per student account — Adobe Stock, VectorStock, Shutterstock, Freepik, Behance.",
        )}
      >
        Stock Publisher Agent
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
      <div className="mb-4">
        <Notice kind="info">
          {t(
            "কীভাবে কাজ করে: এখানে platform-এর নিয়ম অনুযায়ী ফাইল + title/keywords সাজিয়ে ZIP package তৈরি হয়, তারপর এক ক্লিকে ওই platform-এর upload page খোলে — তুমি নিজের account-এ login করে submit চাপবে। কোনো platform-এর password এখানে চাওয়া বা সেভ করা হয় না। সরাসরি API/FTP auto-submit চালু করতে platform-এর API/FTP credentials owner-কে setup করতে হবে (Setup page দেখো)।",
            "How it works: files + title/keywords are packaged per platform rules into a ZIP, then one click opens that platform's upload page — you log into your own account and press submit. No platform password is ever asked for or stored here. Direct API/FTP auto-submit needs the owner to set up platform API/FTP credentials (see Setup).",
          )}
        </Notice>
      </div>

      <h3 className="mb-3 text-lg font-bold">{t("আমার Platform Accounts", "My Platform Accounts")}</h3>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORMS.map((p) => {
          const saved = savedAccounts.get(p.id);
          const draft = accounts[p.id] ?? {
            username: saved?.username ?? "",
            profileUrl: saved?.profileUrl ?? "",
          };
          return (
            <div key={p.id} className={cardCls}>
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold">{p.name}</h4>
                <a
                  href={p.uploadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent2)]"
                >
                  {t("Upload page", "Upload page")} <ExternalLink size={14} aria-hidden />
                </a>
              </div>
              <p className="mt-1 text-xs text-[var(--dim)]">{t(p.ruleBn, p.ruleEn)}</p>
              <div className="mt-3 grid gap-2">
                <input
                  aria-label={`${p.name} username`}
                  className={inputCls}
                  placeholder={t("Username", "Username")}
                  value={draft.username}
                  onChange={(e) =>
                    setAccounts({ ...accounts, [p.id]: { ...draft, username: e.target.value } })
                  }
                />
                <input
                  aria-label={`${p.name} profile URL`}
                  className={inputCls}
                  placeholder={t("Profile URL", "Profile URL")}
                  value={draft.profileUrl}
                  onChange={(e) =>
                    setAccounts({ ...accounts, [p.id]: { ...draft, profileUrl: e.target.value } })
                  }
                />
                <button type="button" className={btnSmall} onClick={() => saveAccount.mutate(p.id)}>
                  {t("সেভ করো", "Save")}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <section className={`${cardCls} mt-5`}>
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <Package size={20} aria-hidden /> {t("Design Package তৈরি করো", "Build a design package")}
        </h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-sm font-medium text-[var(--dim)]">EPS file</span>
            <button type="button" className={btnCls} onClick={() => epsRef.current?.click()}>
              <Upload size={16} aria-hidden /> {epsFile ? epsFile.name : t("EPS বেছে নাও", "Choose EPS")}
            </button>
            <input
              ref={epsRef}
              type="file"
              accept=".eps,application/postscript"
              className="hidden"
              aria-label="EPS file"
              onChange={(e) => setEpsFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm font-medium text-[var(--dim)]">
              {t("JPG preview (একই design)", "JPG preview (same design)")}
            </span>
            <button type="button" className={btnCls} onClick={() => jpgRef.current?.click()}>
              <Upload size={16} aria-hidden /> {jpgFile ? jpgFile.name : t("JPG বেছে নাও", "Choose JPG")}
            </button>
            <input
              ref={jpgRef}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              aria-label="JPG preview file"
              onChange={(e) => setJpgFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <Field label={t("Title *", "Title *")}>
            <input {...FIELDS.saveStockPackage.title} aria-label="Stock title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t("Category", "Category")}>
            <input {...FIELDS.saveStockPackage.category} aria-label="Stock category" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t("Description", "Description")}>
              <textarea
                {...FIELDS.saveStockPackage.description} aria-label="Stock description"
                className={`${inputCls} min-h-20`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t("Keywords (comma দিয়ে আলাদা)", "Keywords (comma separated)")}>
              <textarea
                {...FIELDS.saveStockPackage.keywords} aria-label="Stock keywords"
                className={`${inputCls} min-h-20`}
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="silhouette, vector, black, white background, …"
              />
            </Field>
            <p className="mt-1 text-xs text-[var(--dim)]">
              {keywords.split(",").filter((k) => k.trim()).length} {t("টা keyword", "keywords")}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnCls} disabled={!jpgFile || suggest.isPending} onClick={() => suggest.mutate()}>
            <Sparkles size={16} aria-hidden />
            {suggest.isPending
              ? t("AI metadata লিখছে…", "AI is writing metadata…")
              : t("AI দিয়ে Title/Keywords সাজাও", "AI title/keywords from preview")}
          </button>
        </div>

        <div className="mt-5">
          <span className="mb-2 block text-sm font-medium text-[var(--dim)]">
            {t("কোন platform-এ পাঠাবে?", "Target platforms")}
          </span>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const on = selected.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  className={on ? btnPrimary : btnCls}
                  onClick={() =>
                    setSelected(on ? selected.filter((x) => x !== p.id) : [...selected, p.id])
                  }
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid gap-2">
          {PLATFORMS.filter((p) => selected.includes(p.id)).map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-black p-3"
            >
              <span className="font-bold">{p.name}</span>
              <span className="flex-1 text-xs text-[var(--dim)]">{t(p.ruleBn, p.ruleEn)}</span>
              <button type="button" className={btnSmall} onClick={() => void buildPackage(p)}>
                {t("ZIP Package ডাউনলোড", "Download ZIP package")}
              </button>
              <button
                type="button"
                className={btnSmall}
                onClick={async () => {
                  await copyText(metadataText(p.name));
                  setNotice(t(`${p.name} metadata কপি হয়েছে ✓`, `${p.name} metadata copied ✓`));
                }}
              >
                {t("Metadata কপি", "Copy metadata")}
              </button>
              <a href={p.uploadUrl} target="_blank" rel="noreferrer" className={btnSmall}>
                {t("Upload page খোলো", "Open upload page")} <ExternalLink size={14} aria-hidden />
              </a>
            </div>
          ))}
        </div>

        <button
          type="button"
          className={`${btnPrimary} mt-4`}
          disabled={!title.trim() || !selected.length || savePackage.isPending}
          onClick={() => savePackage.mutate()}
        >
          {t("Package record সেভ করো", "Save package record")}
        </button>
      </section>

      <h3 className="mt-6 mb-3 text-lg font-bold">{t("আমার Submission Packages", "My submission packages")}</h3>
      {stock.isPending ? (
        <p className="text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>
      ) : stock.error ? (
        <Notice kind="error">{errMsg(stock.error)}</Notice>
      ) : stock.data.packages.length ? (
        <div className="grid gap-3">
          {stock.data.packages.map((pkg) => (
            <div key={pkg.id} className={cardCls}>
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{pkg.title}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {pkg.platforms
                      .map((id: string) => PLATFORMS.find((p) => p.id === id)?.name ?? id)
                      .join(" · ")}{" "}
                    · {new Date(pkg.createdAt).toLocaleString()}
                  </p>
                  {pkg.keywords ? (
                    <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{pkg.keywords}</p>
                  ) : null}
                </div>
                <select
                  aria-label={`${t("Status", "Status")} ${pkg.title}`}
                  className="rounded-lg border border-[var(--border)] bg-black px-2 py-2 text-sm"
                  value={pkg.status}
                  onChange={(e) =>
                    updateStatus.mutate({
                      id: pkg.id,
                      status: e.target.value as "prepared" | "submitted" | "approved" | "rejected",
                    })
                  }
                >
                  <option value="prepared">{t("Prepared", "Prepared")}</option>
                  <option value="submitted">{t("Submitted", "Submitted")}</option>
                  <option value="approved">{t("Approved", "Approved")}</option>
                  <option value="rejected">{t("Rejected", "Rejected")}</option>
                </select>
                <button
                  type="button"
                  className={btnSmall}
                  aria-label={`${t("মুছো", "Delete")} ${pkg.title}`}
                  onClick={() => deletePackage.mutate(pkg.id)}
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[var(--dim)]">{t("এখনো কোনো package সেভ হয়নি।", "No packages saved yet.")}</p>
      )}
    </div>
  );
}
