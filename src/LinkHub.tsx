// Student IT Link Hub — "One Student, One Hub, All Links."
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Briefcase,
  Code2,
  ExternalLink,
  Folder,
  GraduationCap,
  Link2,
  Palette,
  Pencil,
  Plus,
  Share2,
  Trash2,
  User,
  Video,
  ArrowDown,
  ArrowUp,
  Globe,
  Lock,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { FIELDS } from "./fields";

import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  copyText,
  errMsg,
  Field,
  inputCls,
  Notice,
  SectionTitle,
  useT,
} from "./ui";

type Hub = ApiResponse<typeof api, "getHub">;
type Group = Hub["groups"][number];
type Link = Hub["ungrouped"][number];

export const CATEGORIES = [
  "AI Tools",
  "Programming",
  "Graphic Design",
  "Video Editing",
  "Freelancing",
  "Portfolio",
  "Social Media",
  "Educational Resources",
  "Other",
] as const;
type Category = (typeof CATEGORIES)[number];

const ICONS: Record<string, typeof Folder> = {
  folder: Folder,
  bot: Bot,
  code: Code2,
  palette: Palette,
  video: Video,
  briefcase: Briefcase,
  user: User,
  share: Share2,
  grad: GraduationCap,
  link: Link2,
};

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function LinkCard({
  link,
  actions,
}: {
  link: Link;
  actions?: React.ReactNode;
}) {
  const host = hostOf(link.url);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-black p-3">
      <div
        aria-hidden
        className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-[var(--accent)] text-lg font-bold text-white"
      >
        {(link.title || host).charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <a
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[var(--text)] hover:text-[var(--accent)]"
        >
          {link.title} <ExternalLink size={14} aria-hidden />
        </a>
        <p className="truncate text-xs text-[var(--dim)]">{host}</p>
        {link.description ? <p className="mt-1 text-sm text-[var(--dim)]">{link.description}</p> : null}
        <span className="mt-1 inline-block rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--dim)]">
          {link.category}
        </span>
      </div>
      {actions}
    </div>
  );
}

export function LinkHub({ token, username }: { token: string; username: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const hub = useQuery({ queryKey: ["hub", token], queryFn: () => api.getHub({ token }) });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [linkForm, setLinkForm] = useState<{
    id?: number;
    url: string;
    title: string;
    description: string;
    category: Category;
    groupId: number | null;
  } | null>(null);
  const [groupForm, setGroupForm] = useState<{
    id?: number;
    name: string;
    description: string;
    icon: string;
    isPublic: boolean;
  } | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [bulkItems, setBulkItems] = useState<{ url: string; title: string; category: Category }[] | null>(null);
  const [bulkGroupId, setBulkGroupId] = useState<number | null>(null);

  const applyHub = (data: Hub) => {
    queryClient.setQueryData(["hub", token], data);
    void queryClient.invalidateQueries({ queryKey: ["me", token] });
  };
  const fail = (e: unknown) => setError(errMsg(e));

  const saveLink = useMutation({
    mutationFn: (f: NonNullable<typeof linkForm>) => api.saveLink({ token, ...f }),
    onSuccess: (data) => {
      applyHub(data);
      setLinkForm(null);
      setNotice(t("লিংক সেভ হয়েছে ✓", "Link saved ✓"));
    },
    onError: fail,
  });
  const deleteLink = useMutation({
    mutationFn: (id: number) => api.deleteLink({ token, id }),
    onSuccess: applyHub,
    onError: fail,
  });
  const moveLink = useMutation({
    mutationFn: (args: { id: number; direction: "up" | "down" }) =>
      api.moveLink({ token, ...args }),
    onSuccess: applyHub,
    onError: fail,
  });
  const saveGroup = useMutation({
    mutationFn: (f: NonNullable<typeof groupForm>) => api.saveGroup({ token, ...f }),
    onSuccess: (data) => {
      applyHub(data);
      setGroupForm(null);
      setNotice(t("গ্রুপ সেভ হয়েছে ✓", "Group saved ✓"));
    },
    onError: fail,
  });
  const deleteGroup = useMutation({
    mutationFn: (id: number) => api.deleteGroup({ token, id }),
    onSuccess: applyHub,
    onError: fail,
  });
  const bulkImport = useMutation({
    mutationFn: () =>
      api.bulkImportLinks({ token, groupId: bulkGroupId, items: bulkItems ?? [] }),
    onSuccess: (data) => {
      applyHub(data.hub);
      setBulkItems(null);
      setBulkText("");
      setNotice(t(`${data.imported}টা লিংক import হয়েছে ✓`, `${data.imported} links imported ✓`));
    },
    onError: fail,
  });

  if (hub.isPending) return <p className="text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>;
  if (hub.error) return <Notice kind="error">{errMsg(hub.error)}</Notice>;
  const data = hub.data;

  const parseBulk = () => {
    const urls = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!urls.length) {
      setError(t("প্রতি লাইনে একটা করে URL দাও।", "Paste one URL per line."));
      return;
    }
    setError("");
    setBulkItems(
      urls.map((raw) => {
        const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        const host = hostOf(url);
        const name = host.split(".")[0] ?? host;
        return {
          url,
          title: name.charAt(0).toUpperCase() + name.slice(1),
          category: "Other" as Category,
        };
      }),
    );
  };

  const linkActions = (link: Link) => (
    <div className="flex flex-none flex-col gap-1">
      <button
        type="button"
        className={btnSmall}
        aria-label={`${t("উপরে নাও", "Move up")} ${link.title}`}
        onClick={() => moveLink.mutate({ id: link.id, direction: "up" })}
      >
        <ArrowUp size={14} aria-hidden />
      </button>
      <button
        type="button"
        className={btnSmall}
        aria-label={`${t("নিচে নাও", "Move down")} ${link.title}`}
        onClick={() => moveLink.mutate({ id: link.id, direction: "down" })}
      >
        <ArrowDown size={14} aria-hidden />
      </button>
      <button
        type="button"
        className={btnSmall}
        aria-label={`${t("এডিট", "Edit")} ${link.title}`}
        onClick={() =>
          setLinkForm({
            id: link.id,
            url: link.url,
            title: link.title,
            description: link.description,
            category: (CATEGORIES as readonly string[]).includes(link.category)
              ? (link.category as Category)
              : "Other",
            groupId: link.groupId,
          })
        }
      >
        <Pencil size={14} aria-hidden />
      </button>
      <button
        type="button"
        className={btnSmall}
        aria-label={`${t("মুছো", "Delete")} ${link.title}`}
        onClick={() => deleteLink.mutate(link.id)}
      >
        <Trash2 size={14} aria-hidden />
      </button>
    </div>
  );

  const groupSection = (group: Group) => {
    const Icon = ICONS[group.icon] ?? Folder;
    return (
      <section key={group.id} className={cardCls}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--surface2)] text-[var(--accent)]">
            <Icon size={22} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{group.name}</h3>
            {group.description ? <p className="text-sm text-[var(--dim)]">{group.description}</p> : null}
            <p className="mt-1 flex items-center gap-1 text-xs text-[var(--dim)]">
              {group.isPublic ? <Globe size={12} aria-hidden /> : <Lock size={12} aria-hidden />}
              {group.isPublic ? t("Public", "Public") : t("Private", "Private")} · /g/{group.slug} ·{" "}
              {group.links.length} {t("লিংক", "links")}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button
              type="button"
              className={btnSmall}
              onClick={async () => {
                await copyText(`/g/${group.slug}`);
                setNotice(t(`কপি হয়েছে: /g/${group.slug}`, `Copied: /g/${group.slug}`));
              }}
            >
              <Share2 size={14} aria-hidden /> {t("URL কপি", "Copy URL")}
            </button>
            <button
              type="button"
              className={btnSmall}
              aria-label={`${t("এডিট", "Edit")} ${group.name}`}
              onClick={() =>
                setGroupForm({
                  id: group.id,
                  name: group.name,
                  description: group.description,
                  icon: group.icon,
                  isPublic: group.isPublic,
                })
              }
            >
              <Pencil size={14} aria-hidden />
            </button>
            <button
              type="button"
              className={btnSmall}
              aria-label={`${t("মুছো", "Delete")} ${group.name}`}
              onClick={() => deleteGroup.mutate(group.id)}
            >
              <Trash2 size={14} aria-hidden />
            </button>
          </div>
        </div>
        <div className="mt-3 grid gap-2">
          {group.links.length ? (
            group.links.map((link) => <LinkCard key={link.id} link={link} actions={linkActions(link)} />)
          ) : (
            <p className="text-sm text-[var(--dim)]">{t("এই গ্রুপে এখনো লিংক নেই।", "No links in this group yet.")}</p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div>
      <SectionTitle sub="One Student, One Hub, All Links.">Student IT Link Hub</SectionTitle>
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

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={cardCls}>
          <p className="text-3xl font-bold tabular-nums">{data.totalLinks}</p>
          <p className="text-sm text-[var(--dim)]">{t("মোট লিংক", "Total links")}</p>
        </div>
        <div className={cardCls}>
          <p className="text-3xl font-bold tabular-nums">{data.totalGroups}</p>
          <p className="text-sm text-[var(--dim)]">{t("মোট গ্রুপ", "Total groups")}</p>
        </div>
        <div className={`${cardCls} col-span-2`}>
          <p className="text-sm text-[var(--dim)]">{t("তোমার Public Profile URL", "Your public profile URL")}</p>
          <p className="mt-1 font-bold">/u/{username}</p>
          <button
            type="button"
            className={`${btnSmall} mt-2`}
            onClick={async () => {
              await copyText(`/u/${username}`);
              setNotice(t(`কপি হয়েছে: /u/${username}`, `Copied: /u/${username}`));
            }}
          >
            <Share2 size={14} aria-hidden /> {t("কপি করো", "Copy")}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={btnPrimary}
          onClick={() =>
            setLinkForm({ url: "", title: "", description: "", category: "Other", groupId: null })
          }
        >
          <Plus size={16} aria-hidden /> {t("Add New Link", "Add New Link")}
        </button>
        <button
          type="button"
          className={btnCls}
          onClick={() =>
            setGroupForm({ name: "", description: "", icon: "folder", isPublic: true })
          }
        >
          <Plus size={16} aria-hidden /> {t("Create New Group", "Create New Group")}
        </button>
      </div>

      {linkForm ? (
        <form
          className={`${cardCls} mb-4 grid gap-3 sm:grid-cols-2`}
          onSubmit={(e) => {
            e.preventDefault();
            if (!linkForm.url.trim()) {
              setError(t("URL দাও।", "Enter a URL."));
              return;
            }
            setError("");
            saveLink.mutate(linkForm);
          }}
        >
          <h3 className="font-bold sm:col-span-2">
            {linkForm.id ? t("লিংক এডিট", "Edit link") : t("নতুন লিংক", "New link")}
          </h3>
          <Field label="URL *">
            <input
              {...FIELDS.saveLink.url} aria-label="Link URL"
              className={inputCls}
              value={linkForm.url}
              onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })}
              placeholder="https://example.com"
            />
          </Field>
          <Field label={t("Title (খালি রাখলে website-এর নাম বসবে)", "Title (blank = site name)")}>
            <input
              {...FIELDS.saveLink.title} aria-label="Link title"
              className={inputCls}
              value={linkForm.title}
              onChange={(e) => setLinkForm({ ...linkForm, title: e.target.value })}
            />
          </Field>
          <Field label={t("Description", "Description")}>
            <input
              {...FIELDS.saveLink.description} aria-label="Link description"
              className={inputCls}
              value={linkForm.description}
              onChange={(e) => setLinkForm({ ...linkForm, description: e.target.value })}
            />
          </Field>
          <Field label={t("Category", "Category")}>
            <select
              aria-label="Link category"
              className={inputCls}
              value={linkForm.category}
              onChange={(e) => setLinkForm({ ...linkForm, category: e.target.value as Category })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Group", "Group")}>
            <select
              aria-label="Link group"
              className={inputCls}
              value={linkForm.groupId ?? ""}
              onChange={(e) =>
                setLinkForm({ ...linkForm, groupId: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">{t("কোনো গ্রুপ নয়", "No group")}</option>
              {data.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={btnPrimary} disabled={saveLink.isPending}>
              {t("সেভ করো", "Save")}
            </button>
            <button type="button" className={btnCls} onClick={() => setLinkForm(null)}>
              {t("বাতিল", "Cancel")}
            </button>
          </div>
        </form>
      ) : null}

      {groupForm ? (
        <form
          className={`${cardCls} mb-4 grid gap-3 sm:grid-cols-2`}
          onSubmit={(e) => {
            e.preventDefault();
            if (!groupForm.name.trim()) {
              setError(t("গ্রুপের নাম দাও।", "Enter a group name."));
              return;
            }
            setError("");
            saveGroup.mutate(groupForm);
          }}
        >
          <h3 className="font-bold sm:col-span-2">
            {groupForm.id ? t("গ্রুপ এডিট", "Edit group") : t("নতুন গ্রুপ", "New group")}
          </h3>
          <Field label={t("Group name *", "Group name *")}>
            <input
              {...FIELDS.saveGroup.name} aria-label="Group name"
              className={inputCls}
              value={groupForm.name}
              onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              placeholder="My AI Tools"
            />
          </Field>
          <Field label={t("Description", "Description")}>
            <input
              {...FIELDS.saveGroup.description} aria-label="Group description"
              className={inputCls}
              value={groupForm.description}
              onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
            />
          </Field>
          <Field label={t("Icon", "Icon")}>
            <select
              aria-label="Group icon"
              className={inputCls}
              value={groupForm.icon}
              onChange={(e) => setGroupForm({ ...groupForm, icon: e.target.value })}
            >
              {Object.keys(ICONS).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Visibility", "Visibility")}>
            <select
              aria-label="Group visibility"
              className={inputCls}
              value={groupForm.isPublic ? "public" : "private"}
              onChange={(e) => setGroupForm({ ...groupForm, isPublic: e.target.value === "public" })}
            >
              <option value="public">{t("Public — সবাই দেখতে পারবে", "Public — anyone can view")}</option>
              <option value="private">{t("Private — শুধু আমি", "Private — only me")}</option>
            </select>
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={btnPrimary} disabled={saveGroup.isPending}>
              {t("সেভ করো", "Save")}
            </button>
            <button type="button" className={btnCls} onClick={() => setGroupForm(null)}>
              {t("বাতিল", "Cancel")}
            </button>
          </div>
        </form>
      ) : null}

      <div className="grid gap-4">
        {data.groups.map(groupSection)}
        {data.ungrouped.length ? (
          <section className={cardCls}>
            <h3 className="mb-3 font-bold">{t("গ্রুপ ছাড়া লিংক", "Ungrouped links")}</h3>
            <div className="grid gap-2">
              {data.ungrouped.map((link) => (
                <LinkCard key={link.id} link={link} actions={linkActions(link)} />
              ))}
            </div>
          </section>
        ) : null}
        {!data.groups.length && !data.ungrouped.length ? (
          <div className={cardCls}>
            <p className="text-[var(--dim)]">
              {t(
                "এখনো কোনো লিংক নেই। উপরে “Add New Link” চাপো, অথবা নিচে একসাথে অনেক লিংক import করো।",
                "No links yet. Tap “Add New Link” above, or bulk-import many links below.",
              )}
            </p>
          </div>
        ) : null}
      </div>

      {/* Bulk import */}
      <section className={`${cardCls} mt-4`}>
        <h3 className="font-bold">{t("Bulk Link Import", "Bulk Link Import")}</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {t(
            "প্রতি লাইনে একটা করে URL পেস্ট করো। সেভের আগে title/category এডিট করতে পারবে।",
            "Paste one URL per line. You can edit titles/categories before saving.",
          )}
        </p>
        <textarea
          aria-label={t("Bulk URLs, প্রতি লাইনে একটা", "Bulk URLs, one per line")}
          className={`${inputCls} mt-3 min-h-28`}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={"https://chatgpt.com\nhttps://github.com\nhttps://behance.net"}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnCls} onClick={parseBulk}>
            {t("লিংকগুলো সাজাও", "Prepare links")}
          </button>
        </div>
        {bulkItems ? (
          <div className="mt-4 grid gap-2">
            {bulkItems.map((item, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-[var(--border)] bg-black p-3 sm:grid-cols-[1fr_1fr_160px_auto]">
                <input
                  aria-label={`Import URL ${i + 1}`}
                  className={inputCls}
                  value={item.url}
                  onChange={(e) => {
                    const next = [...bulkItems];
                    next[i] = { ...item, url: e.target.value };
                    setBulkItems(next);
                  }}
                />
                <input
                  aria-label={`Import title ${i + 1}`}
                  className={inputCls}
                  value={item.title}
                  onChange={(e) => {
                    const next = [...bulkItems];
                    next[i] = { ...item, title: e.target.value };
                    setBulkItems(next);
                  }}
                />
                <select
                  aria-label={`Import category ${i + 1}`}
                  className={inputCls}
                  value={item.category}
                  onChange={(e) => {
                    const next = [...bulkItems];
                    next[i] = { ...item, category: e.target.value as Category };
                    setBulkItems(next);
                  }}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={btnSmall}
                  aria-label={`${t("বাদ দাও", "Remove")} ${item.url}`}
                  onClick={() => setBulkItems(bulkItems.filter((_, j) => j !== i))}
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-2">
              <Field label={t("কোন গ্রুপে রাখবে?", "Put into group")}>
                <select
                  aria-label="Bulk import group"
                  className={inputCls}
                  value={bulkGroupId ?? ""}
                  onChange={(e) => setBulkGroupId(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">{t("কোনো গ্রুপ নয়", "No group")}</option>
                  {data.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="button"
                className={btnPrimary}
                disabled={!bulkItems.length || bulkImport.isPending}
                onClick={() => bulkImport.mutate()}
              >
                {t(`${bulkItems.length}টা লিংক সেভ করো`, `Save ${bulkItems.length} links`)}
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
