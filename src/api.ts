// IT Computer City — data layer for the GitHub / self-hosted build.
//
// Two modes, chosen automatically from environment variables:
//  1. Supabase mode (recommended for real students): set
//     VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY. Auth + database live in
//     Supabase; Row Level Security (supabase/schema.sql) keeps every
//     student's data separate and private. Public profile/group pages work
//     for visitors without an account.
//  2. Local/demo mode (no env vars): accounts and data live in this
//     browser's localStorage only. Good for trying the site on GitHub
//     Pages, NOT for real multi-student use — data does not sync between
//     devices and public links only work in the same browser.
//
// AI features call the serverless function in /api/ai.js (Vercel), which
// holds OPENAI_API_KEY server-side. The key never reaches the browser.
// No stock-platform or YouTube passwords are ever asked for or stored.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type ApiResponse<T, K extends keyof T> = T[K] extends (...args: any[]) => any ? Awaited<ReturnType<T[K]>> : never;

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const SUPABASE_ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";
const OWNER_EMAIL = ((import.meta.env.VITE_OWNER_EMAIL as string | undefined) ?? "").toLowerCase();
export const SUPABASE_MODE = Boolean(SUPABASE_URL && SUPABASE_ANON);
const sb: SupabaseClient | null = SUPABASE_MODE ? createClient(SUPABASE_URL, SUPABASE_ANON) : null;

export interface UserOut { id: number; name: string; email: string; username: string; bio: string; createdAt: string }
export interface LinkOut { id: number; groupId: number | null; url: string; title: string; description: string; category: string; sortOrder: number }
export interface GroupOut { id: number; name: string; description: string; icon: string; slug: string; isPublic: boolean; sortOrder: number; links: LinkOut[] }
export interface Analysis { subject: string; designStyle: string; typography: string; silhouette: string; shapesSymbols: string; composition: string; visualElements: string[]; artisticCharacteristics: string; theme: string; visibleText: string; keywords: string[]; categories: string[] }

export const DEFAULT_CATEGORIES = [
  "Typography Designs", "Silhouette Designs", "Minimalist Graphics",
  "Geometric Designs", "Vintage Graphics", "Modern Vector Designs",
  "Icon and Symbol Designs", "Creative Text Compositions",
  "Artistic Illustrations", "Experimental Concept Designs",
];
const SPEC_SUFFIX =
  "Pure black (#000000) artwork on a pure white (#FFFFFF) background, " +
  "2000 × 2000 pixels, 1:1 square format. No color, no gradients, " +
  "no shadows, no 3D effects, no photographic background.";
function withSpec(body: string): string {
  const clean = body.trim().replace(/\s+/g, " ");
  return `${/[.!?]$/.test(clean) ? clean : `${clean}.`} ${SPEC_SUFFIX}`;
}
function slugify(v: string): string {
  return v.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "group";
}
function normalizeUrl(raw: string): string {
  const t = raw.trim();
  const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http/https links are allowed.");
  return u.toString();
}
function domainTitle(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    const base = h.split(".")[0] ?? h;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch { return url; }
}
const now = () => new Date().toISOString();

// ---------- local/demo database (browser only) ----------
interface LocalUser extends UserOut { passwordHash: string; passwordSalt: string }
interface LocalDb {
  users: LocalUser[]; sessions: Record<string, { userId: number; expiresAt: number }>;
  groups: (Omit<GroupOut, "links"> & { userId: number })[];
  links: (LinkOut & { userId: number })[];
  promptRuns: { id: number; userId: number; title: string; analysis: Analysis; imageUrl: string | null; createdAt: string }[];
  prompts: { id: number; runId: number; userId: number; category: string; body: string; sortOrder: number }[];
  images: { id: number; userId: number; prompt: string; orientation: string; url: string; createdAt: string }[];
  platformAccounts: { userId: number; platform: string; username: string; profileUrl: string }[];
  stockPackages: { id: number; userId: number; title: string; description: string; keywords: string; category: string; platforms: string[]; status: string; createdAt: string }[];
  youtubeChannels: { userId: number; channelName: string; channelUrl: string }[];
  youtubeUploads: { id: number; userId: number; title: string; description: string; tags: string; privacy: string; fileName: string; status: string; videoId: string; createdAt: string }[];
  settings: Record<string, string>; seq: Record<string, number>;
}
const DB_KEY = "icc-local-db-v1";
function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as LocalDb;
  } catch { /* fresh db below */ }
  return { users: [], sessions: {}, groups: [], links: [], promptRuns: [], prompts: [], images: [], platformAccounts: [], stockPackages: [], youtubeChannels: [], youtubeUploads: [], settings: {}, seq: {} };
}
function saveDb(db: LocalDb) {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
  catch { throw new Error("Browser storage is full. Delete some generated images/prompt history, or use Supabase mode. / Browser storage ভরে গেছে।"); }
}
function nextId(db: LocalDb, table: string): number {
  db.seq[table] = (db.seq[table] ?? 0) + 1;
  return db.seq[table];
}
const enc = new TextEncoder();
function toHex(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(saltHex).buffer as ArrayBuffer, iterations: 100_000, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}
const randomHex = (n: number) => toHex(crypto.getRandomValues(new Uint8Array(n)));
function localUser(db: LocalDb, token: string): LocalUser {
  const s = db.sessions[token];
  if (!s || s.expiresAt < Date.now()) throw new Error("Session expired. Please log in again. / আবার লগ ইন করো।");
  const u = db.users.find((x) => x.id === s.userId);
  if (!u) throw new Error("Account not found. Please log in again.");
  return u;
}
const toUser = (u: LocalUser): UserOut => ({ id: u.id, name: u.name, email: u.email, username: u.username, bio: u.bio, createdAt: u.createdAt });
function hubFrom(groups: LocalDb["groups"], links: LocalDb["links"]) {
  const gs = [...groups].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const ls = [...links].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const strip = (l: LocalDb["links"][number]): LinkOut => ({ id: l.id, groupId: l.groupId, url: l.url, title: l.title, description: l.description, category: l.category, sortOrder: l.sortOrder });
  return {
    groups: gs.map((g) => ({ id: g.id, name: g.name, description: g.description, icon: g.icon, slug: g.slug, isPublic: g.isPublic, sortOrder: g.sortOrder, links: ls.filter((l) => l.groupId === g.id).map(strip) })),
    ungrouped: ls.filter((l) => l.groupId == null).map(strip),
    totalLinks: ls.length, totalGroups: gs.length,
  };
}

// ---------- Supabase helpers ----------
interface ProfileRow { id: string; numeric_id: number; name: string; email: string; username: string; bio: string; is_owner: boolean; created_at: string }
const profileToUser = (p: ProfileRow): UserOut => ({ id: p.numeric_id, name: p.name, email: p.email, username: p.username, bio: p.bio ?? "", createdAt: p.created_at });
function sbErr(e: { message: string } | null): never { throw new Error(e?.message ?? "Database error."); }
async function sbProfile(): Promise<ProfileRow> {
  if (!sb) throw new Error("Supabase is not configured.");
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) throw new Error("Session expired. Please log in again. / আবার লগ ইন করো।");
  const { data, error } = await sb.from("profiles").select("id,numeric_id,name,username,bio,is_owner,created_at").eq("id", auth.user.id).single();
  if (error || !data) sbErr(error);
  return { ...(data as Omit<ProfileRow, "email">), email: auth.user.email ?? "" };
}
async function sbHub(userUuid: string) {
  if (!sb) throw new Error("Supabase is not configured.");
  const [{ data: groups, error: ge }, { data: links, error: le }] = await Promise.all([
    sb.from("link_groups").select("*").eq("user_id", userUuid).order("sort_order").order("id"),
    sb.from("links").select("*").eq("user_id", userUuid).order("sort_order").order("id"),
  ]);
  if (ge) sbErr(ge); if (le) sbErr(le);
  return hubFrom(
    (groups ?? []).map((g: any) => ({ id: g.id, userId: 0, name: g.name, description: g.description ?? "", icon: g.icon, slug: g.slug, isPublic: g.is_public, sortOrder: g.sort_order })),
    (links ?? []).map((l: any) => ({ id: l.id, userId: 0, groupId: l.group_id, url: l.url, title: l.title, description: l.description ?? "", category: l.category, sortOrder: l.sort_order })),
  );
}
async function aiCall(token: string, kind: string, payload: Record<string, unknown>): Promise<any> {
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind, ...payload }),
    });
  } catch {
    throw new Error("AI server (/api/ai) is not reachable. Deploy on Vercel and set OPENAI_API_KEY — AI does not run on GitHub Pages alone. / AI চালু করতে Vercel-এ deploy করে OPENAI_API_KEY বসাও।");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `AI request failed (${res.status}). Check OPENAI_API_KEY in Vercel environment variables.`);
  return data;
}
function normalizeCategories(raw: string[]): string[] {
  const out: string[] = [];
  for (const name of [...(raw ?? []), ...DEFAULT_CATEGORIES]) {
    const clean = String(name).trim();
    if (clean && !out.some((c) => c.toLowerCase() === clean.toLowerCase())) out.push(clean);
    if (out.length === 10) break;
  }
  return out;
}

export const api = {
  // ---------- auth ----------
  async register(args: { name: string; email: string; username: string; password: string }) {
    const email = args.email.trim().toLowerCase();
    const username = args.username.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(username))
      throw new Error("Username: 3-30 lowercase letters, numbers or hyphens.");
    if (sb) {
      const { data: taken } = await sb.from("profiles").select("id").eq("username", username).maybeSingle();
      if (taken) throw new Error("This username is taken. Choose another. / এই username অন্য কেউ নিয়েছে।");
      const { data, error } = await sb.auth.signUp({ email, password: args.password, options: { data: { name: args.name, username } } });
      if (error) sbErr(error);
      if (!data.session || !data.user)
        throw new Error("Account created. Confirm your email, then log in. (Owner: you can turn off email confirmation in Supabase → Authentication.) / ইমেইল confirm করে লগ ইন করো।");
      const { data: profile, error: pe } = await sb.from("profiles")
        .insert({ id: data.user.id, name: args.name.trim(), email, username }).select("id,numeric_id,name,username,bio,is_owner,created_at").single();
      if (pe || !profile) sbErr(pe);
      return { token: data.session.access_token, user: profileToUser({ ...(profile as Omit<ProfileRow, "email">), email }) };
    }
    const db = loadDb();
    if (db.users.some((u) => u.email === email)) throw new Error("This email is already registered. Log in instead. / এই ইমেইল দিয়ে অ্যাকাউন্ট আছে, লগ ইন করো।");
    if (db.users.some((u) => u.username === username)) throw new Error("This username is taken. Choose another. / এই username অন্য কেউ নিয়েছে।");
    const salt = randomHex(16);
    const user: LocalUser = { id: nextId(db, "users"), name: args.name.trim(), email, username, bio: "", createdAt: now(), passwordSalt: salt, passwordHash: await hashPassword(args.password, salt) };
    db.users.push(user);
    const token = randomHex(32);
    db.sessions[token] = { userId: user.id, expiresAt: Date.now() + 30 * 864e5 };
    saveDb(db);
    return { token, user: toUser(user) };
  },
  async login(args: { identifier: string; password: string }) {
    const id = args.identifier.trim().toLowerCase();
    if (sb) {
      let email = id;
      if (!id.includes("@")) {
        const { data, error } = await sb.rpc("email_for_username", { p_username: id });
        if (error || !data) throw new Error("No account found for this email/username. / অ্যাকাউন্ট পাওয়া যায়নি।");
        email = data as string;
      }
      const { data, error } = await sb.auth.signInWithPassword({ email, password: args.password });
      if (error || !data.session) throw new Error("Wrong email/username or password. / ইমেইল/username বা পাসওয়ার্ড ভুল।");
      const profile = await sbProfile();
      return { token: data.session.access_token, user: profileToUser(profile) };
    }
    const db = loadDb();
    const user = db.users.find((u) => u.email === id || u.username === id);
    if (!user) throw new Error("No account found for this email/username. / অ্যাকাউন্ট পাওয়া যায়নি।");
    if ((await hashPassword(args.password, user.passwordSalt)) !== user.passwordHash)
      throw new Error("Wrong password. Try again. / পাসওয়ার্ড ভুল হয়েছে।");
    const token = randomHex(32);
    db.sessions[token] = { userId: user.id, expiresAt: Date.now() + 30 * 864e5 };
    saveDb(db);
    return { token, user: toUser(user) };
  },
  async logout(_args: { token: string }) {
    if (sb) { await sb.auth.signOut(); return { ok: true as const }; }
    const db = loadDb(); delete db.sessions[_args.token]; saveDb(db);
    return { ok: true as const };
  },
  async me(args: { token: string }) {
    if (sb) {
      const p = await sbProfile();
      const count = async (table: string) => {
        const { count: c } = await sb!.from(table).select("id", { count: "exact", head: true }).eq("user_id", p.id);
        return c ?? 0;
      };
      const [links, groups, promptRuns, images, stockPackages, youtubeUploads] = await Promise.all(
        ["links", "link_groups", "prompt_runs", "generated_images", "stock_packages", "youtube_uploads"].map(count));
      return { user: profileToUser(p), counts: { links, groups, promptRuns, images, stockPackages, youtubeUploads } };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const n = (rows: { userId: number }[]) => rows.filter((r) => r.userId === u.id).length;
    return { user: toUser(u), counts: { links: n(db.links), groups: n(db.groups), promptRuns: n(db.promptRuns), images: n(db.images), stockPackages: n(db.stockPackages), youtubeUploads: n(db.youtubeUploads) } };
  },
  async updateProfile(args: { token: string; name: string; bio: string }) {
    if (sb) {
      const p = await sbProfile();
      const { data, error } = await sb.from("profiles").update({ name: args.name.trim(), bio: args.bio.trim() }).eq("id", p.id).select("id,numeric_id,name,username,bio,is_owner,created_at").single();
      if (error || !data) sbErr(error);
      return { user: profileToUser({ ...(data as Omit<ProfileRow, "email">), email: p.email }) };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    u.name = args.name.trim(); u.bio = args.bio.trim(); saveDb(db);
    return { user: toUser(u) };
  },
  // ---------- Student IT Link Hub ----------
  async getHub(args: { token: string }) {
    if (sb) { const p = await sbProfile(); return sbHub(p.id); }
    const db = loadDb(); const u = localUser(db, args.token);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async saveGroup(args: { token: string; id?: number; name: string; description?: string; icon?: string; isPublic?: boolean }) {
    const description = args.description ?? "", icon = args.icon ?? "folder", isPublic = args.isPublic ?? true;
    if (sb) {
      const p = await sbProfile();
      const slug = `${p.username}-${slugify(args.name)}`;
      if (args.id) {
        const { error } = await sb.from("link_groups").update({ name: args.name.trim(), description, icon, is_public: isPublic, slug }).eq("id", args.id).eq("user_id", p.id);
        if (error) sbErr(error);
      } else {
        const hub = await sbHub(p.id);
        const { error } = await sb.from("link_groups").insert({ user_id: p.id, name: args.name.trim(), description, icon, is_public: isPublic, slug, sort_order: hub.totalGroups });
        if (error) sbErr(error);
      }
      return sbHub(p.id);
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const slug = `${u.username}-${slugify(args.name)}`;
    if (args.id) {
      const g = db.groups.find((x) => x.id === args.id && x.userId === u.id);
      if (!g) throw new Error("Group not found.");
      Object.assign(g, { name: args.name.trim(), description, icon, isPublic, slug });
    } else {
      db.groups.push({ id: nextId(db, "groups"), userId: u.id, name: args.name.trim(), description, icon, isPublic, slug, sortOrder: db.groups.filter((g) => g.userId === u.id).length });
    }
    saveDb(db);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async deleteGroup(args: { token: string; id: number }) {
    if (sb) {
      const p = await sbProfile();
      await sb.from("links").update({ group_id: null }).eq("group_id", args.id).eq("user_id", p.id);
      const { error } = await sb.from("link_groups").delete().eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return sbHub(p.id);
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.links.forEach((l) => { if (l.userId === u.id && l.groupId === args.id) l.groupId = null; });
    db.groups = db.groups.filter((g) => !(g.id === args.id && g.userId === u.id));
    saveDb(db);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async saveLink(args: { token: string; id?: number; url: string; title?: string; description?: string; category?: string; groupId?: number | null }) {
    const url = normalizeUrl(args.url);
    const title = (args.title ?? "").trim() || domainTitle(url);
    const description = args.description ?? "", category = args.category ?? "Other", groupId = args.groupId ?? null;
    if (sb) {
      const p = await sbProfile();
      if (args.id) {
        const { error } = await sb.from("links").update({ url, title, description, category, group_id: groupId }).eq("id", args.id).eq("user_id", p.id);
        if (error) sbErr(error);
      } else {
        const hub = await sbHub(p.id);
        const { error } = await sb.from("links").insert({ user_id: p.id, url, title, description, category, group_id: groupId, sort_order: hub.totalLinks });
        if (error) sbErr(error);
      }
      return sbHub(p.id);
    }
    const db = loadDb(); const u = localUser(db, args.token);
    if (args.id) {
      const l = db.links.find((x) => x.id === args.id && x.userId === u.id);
      if (!l) throw new Error("Link not found.");
      Object.assign(l, { url, title, description, category, groupId });
    } else {
      db.links.push({ id: nextId(db, "links"), userId: u.id, url, title, description, category, groupId, sortOrder: db.links.filter((l) => l.userId === u.id).length });
    }
    saveDb(db);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async deleteLink(args: { token: string; id: number }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("links").delete().eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return sbHub(p.id);
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.links = db.links.filter((l) => !(l.id === args.id && l.userId === u.id));
    saveDb(db);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async moveLink(args: { token: string; id: number; direction: "up" | "down" }) {
    const swap = (rows: { id: number; sortOrder: number }[]) => {
      const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
      const i = sorted.findIndex((r) => r.id === args.id);
      const j = args.direction === "up" ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < sorted.length) { const a = sorted[i]!, b = sorted[j]!; sorted[i] = b; sorted[j] = a; }
      sorted.forEach((r, idx) => { r.sortOrder = idx; });
      return sorted;
    };
    if (sb) {
      const p = await sbProfile();
      const hub = await sbHub(p.id);
      const all = [...hub.ungrouped, ...hub.groups.flatMap((g) => g.links)];
      for (const r of swap(all)) await sb.from("links").update({ sort_order: r.sortOrder }).eq("id", r.id).eq("user_id", p.id);
      return sbHub(p.id);
    }
    const db = loadDb(); const u = localUser(db, args.token);
    swap(db.links.filter((l) => l.userId === u.id));
    saveDb(db);
    return hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id));
  },
  async bulkImportLinks(args: { token: string; groupId?: number | null; items: { url: string; title?: string; category?: string }[] }) {
    const groupId = args.groupId ?? null;
    const clean = args.items.flatMap((item) => {
      try { const url = normalizeUrl(item.url); return [{ url, title: (item.title ?? "").trim() || domainTitle(url), category: item.category ?? "Other" }]; }
      catch { return []; }
    });
    if (sb) {
      const p = await sbProfile();
      const hub = await sbHub(p.id);
      const rows = clean.map((c, i) => ({ user_id: p.id, group_id: groupId, url: c.url, title: c.title, category: c.category, sort_order: hub.totalLinks + i }));
      if (rows.length) { const { error } = await sb.from("links").insert(rows); if (error) sbErr(error); }
      return { imported: rows.length, hub: await sbHub(p.id) };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    let order = db.links.filter((l) => l.userId === u.id).length;
    for (const c of clean) db.links.push({ id: nextId(db, "links"), userId: u.id, groupId, ...c, description: "", sortOrder: order++ });
    saveDb(db);
    return { imported: clean.length, hub: hubFrom(db.groups.filter((g) => g.userId === u.id), db.links.filter((l) => l.userId === u.id)) };
  },
  async publicProfile(args: { username: string }) {
    const username = args.username.trim().toLowerCase();
    if (sb) {
      const { data: prof } = await sb.from("profiles").select("id,name,username,bio").eq("username", username).maybeSingle();
      if (!prof) return { found: false, name: "", username, bio: "", groups: [] as GroupOut[] };
      const { data: groups } = await sb.from("link_groups").select("*").eq("user_id", prof.id).eq("is_public", true).order("sort_order").order("id");
      const { data: links } = await sb.from("links").select("*").eq("user_id", prof.id).order("sort_order").order("id");
      const hub = hubFrom(
        (groups ?? []).map((g: any) => ({ id: g.id, userId: 0, name: g.name, description: g.description ?? "", icon: g.icon, slug: g.slug, isPublic: true, sortOrder: g.sort_order })),
        (links ?? []).filter((l: any) => (groups ?? []).some((g: any) => g.id === l.group_id))
          .map((l: any) => ({ id: l.id, userId: 0, groupId: l.group_id, url: l.url, title: l.title, description: l.description ?? "", category: l.category, sortOrder: l.sort_order })));
      return { found: true, name: prof.name, username: prof.username, bio: prof.bio ?? "", groups: hub.groups };
    }
    const db = loadDb();
    const u = db.users.find((x) => x.username === username);
    if (!u) return { found: false, name: "", username, bio: "", groups: [] as GroupOut[] };
    const hub = hubFrom(db.groups.filter((g) => g.userId === u.id && g.isPublic), db.links.filter((l) => l.userId === u.id));
    return { found: true, name: u.name, username: u.username, bio: u.bio, groups: hub.groups };
  },
  async publicGroup(args: { slug: string }) {
    const slug = args.slug.trim().toLowerCase();
    if (sb) {
      const { data: g } = await sb.from("link_groups").select("*").eq("slug", slug).eq("is_public", true).maybeSingle();
      if (!g) return { found: false, ownerName: "", ownerUsername: "", group: null as GroupOut | null };
      const [{ data: owner }, { data: links }] = await Promise.all([
        sb.from("profiles").select("name,username").eq("id", g.user_id).maybeSingle(),
        sb.from("links").select("*").eq("group_id", g.id).order("sort_order").order("id"),
      ]);
      const hub = hubFrom(
        [{ id: g.id, userId: 0, name: g.name, description: g.description ?? "", icon: g.icon, slug: g.slug, isPublic: true, sortOrder: g.sort_order }],
        (links ?? []).map((l: any) => ({ id: l.id, userId: 0, groupId: l.group_id, url: l.url, title: l.title, description: l.description ?? "", category: l.category, sortOrder: l.sort_order })));
      return { found: true, ownerName: owner?.name ?? "", ownerUsername: owner?.username ?? "", group: hub.groups[0] ?? null };
    }
    const db = loadDb();
    const g = db.groups.find((x) => x.slug === slug && x.isPublic);
    if (!g) return { found: false, ownerName: "", ownerUsername: "", group: null as GroupOut | null };
    const owner = db.users.find((u) => u.id === g.userId);
    const hub = hubFrom([g], db.links.filter((l) => l.groupId === g.id));
    return { found: true, ownerName: owner?.name ?? "", ownerUsername: owner?.username ?? "", group: hub.groups[0] ?? null };
  },
  // ---------- Black & White Design Prompt Generator (text only) ----------
  async analyzeReference(args: { token: string; dataBase64: string; mimeType: string; filename?: string; direction?: string; lang?: "bn" | "en" }) {
    if (args.mimeType !== "image/jpeg" && args.mimeType !== "image/png")
      throw new Error("Only JPG, PNG, and WEBP images are supported.");
    const data = await aiCall(args.token, "analyze", { dataBase64: args.dataBase64, mimeType: args.mimeType, direction: args.direction ?? "", lang: args.lang ?? "bn", categories: DEFAULT_CATEGORIES });
    const a = data.analysis as Analysis;
    return { analysis: { ...a, categories: normalizeCategories(a.categories) } };
  },
  async generatePromptBatch(args: { token: string; analysis: Analysis; categories: string[]; direction?: string; variationSeed?: string }) {
    const ask = async (cats: { name: string; count: number; avoid: string[] }[]) =>
      (await aiCall(args.token, "promptBatch", { analysis: args.analysis, cats, direction: args.direction ?? "", variationSeed: args.variationSeed ?? "" })).categories as { name: string; prompts: string[] }[];
    const byName = new Map<string, string[]>();
    const merge = (cats: { name: string; prompts: string[] }[], allowed: string[]) => {
      for (const cat of cats) {
        const match = allowed.find((c) => c.toLowerCase() === cat.name.trim().toLowerCase()) ?? allowed.find((c) => (byName.get(c) ?? []).length < 10);
        if (match) byName.set(match, [...(byName.get(match) ?? []), ...cat.prompts.map((p) => p.trim()).filter(Boolean)]);
      }
    };
    merge(await ask(args.categories.map((name) => ({ name, count: 10, avoid: [] }))), args.categories);
    const short = args.categories.filter((name) => (byName.get(name) ?? []).length < 10);
    if (short.length)
      merge(await ask(short.map((name) => ({ name, count: 10 - (byName.get(name) ?? []).length, avoid: (byName.get(name) ?? []).slice(0, 10) }))), short);
    return {
      categories: args.categories.map((name) => {
        const prompts = [...new Set(byName.get(name) ?? [])].slice(0, 10);
        if (prompts.length < 10) throw new Error(`Only ${prompts.length} of 10 prompts came back for "${name}". Please retry.`);
        return { name, prompts: prompts.map(withSpec) };
      }),
    };
  },
  async savePromptRun(args: { token: string; title?: string; analysis: Analysis; imageBase64?: string; imageMimeType?: string; prompts: { category: string; body: string }[] }) {
    const title = (args.title ?? "").trim() || args.analysis.subject.slice(0, 80);
    const imageUrl = args.imageBase64 ? `data:${args.imageMimeType ?? "image/jpeg"};base64,${args.imageBase64}` : null;
    if (sb) {
      const p = await sbProfile();
      const { data: run, error } = await sb.from("prompt_runs")
        .insert({ user_id: p.id, title, analysis_json: args.analysis, image_url: imageUrl }).select("id").single();
      if (error || !run) sbErr(error);
      const rows = args.prompts.map((pr, i) => ({ run_id: run.id, user_id: p.id, category: pr.category, body: pr.body, sort_order: i }));
      const { error: pe } = await sb.from("prompts").insert(rows);
      if (pe) sbErr(pe);
      return { runId: run.id as number };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const runId = nextId(db, "promptRuns");
    db.promptRuns.push({ id: runId, userId: u.id, title, analysis: args.analysis, imageUrl, createdAt: now() });
    args.prompts.forEach((pr, i) => db.prompts.push({ id: nextId(db, "prompts"), runId, userId: u.id, category: pr.category, body: pr.body, sortOrder: i }));
    saveDb(db);
    return { runId };
  },
  async listPromptRuns(args: { token: string }) {
    if (sb) {
      const p = await sbProfile();
      const { data, error } = await sb.from("prompt_runs").select("id,title,image_url,created_at,prompts(count)")
        .eq("user_id", p.id).order("id", { ascending: false }).limit(50);
      if (error) sbErr(error);
      return { runs: (data ?? []).map((r: any) => ({ id: r.id, title: r.title, promptCount: r.prompts?.[0]?.count ?? 0, imageUrl: r.image_url ?? null, createdAt: r.created_at })) };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    return { runs: db.promptRuns.filter((r) => r.userId === u.id).sort((a, b) => b.id - a.id).slice(0, 50)
      .map((r) => ({ id: r.id, title: r.title, promptCount: db.prompts.filter((x) => x.runId === r.id).length, imageUrl: r.imageUrl, createdAt: r.createdAt })) };
  },
  async getPromptRun(args: { token: string; runId: number }) {
    if (sb) {
      const p = await sbProfile();
      const { data: run, error } = await sb.from("prompt_runs").select("*").eq("id", args.runId).eq("user_id", p.id).maybeSingle();
      if (error) sbErr(error);
      if (!run) throw new Error("Generation not found.");
      const { data: ps } = await sb.from("prompts").select("*").eq("run_id", run.id).order("sort_order").order("id");
      return { id: run.id, title: run.title, analysis: run.analysis_json as Analysis, imageUrl: run.image_url ?? null,
        prompts: (ps ?? []).map((x: any) => ({ id: x.id, category: x.category, body: x.body, sortOrder: x.sort_order })), createdAt: run.created_at };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const run = db.promptRuns.find((r) => r.id === args.runId && r.userId === u.id);
    if (!run) throw new Error("Generation not found.");
    return { id: run.id, title: run.title, analysis: run.analysis, imageUrl: run.imageUrl,
      prompts: db.prompts.filter((x) => x.runId === run.id).sort((a, b) => a.sortOrder - b.sortOrder)
        .map((x) => ({ id: x.id, category: x.category, body: x.body, sortOrder: x.sortOrder })), createdAt: run.createdAt };
  },
  async deletePromptRun(args: { token: string; runId: number }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("prompt_runs").delete().eq("id", args.runId).eq("user_id", p.id);
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.promptRuns = db.promptRuns.filter((r) => !(r.id === args.runId && r.userId === u.id));
    db.prompts = db.prompts.filter((x) => !(x.runId === args.runId && x.userId === u.id));
    saveDb(db);
    return { ok: true as const };
  },
  async regeneratePrompt(args: { token: string; promptId?: number; category: string; analysis: Analysis; avoid?: string[] }) {
    const data = await aiCall(args.token, "regenerate", { category: args.category, analysis: args.analysis, avoid: args.avoid ?? [] });
    const body = withSpec(String(data.prompt ?? ""));
    if (args.promptId) {
      if (sb) {
        const p = await sbProfile();
        await sb.from("prompts").update({ body }).eq("id", args.promptId).eq("user_id", p.id);
      } else {
        const db = loadDb(); const u = localUser(db, args.token);
        const row = db.prompts.find((x) => x.id === args.promptId && x.userId === u.id);
        if (row) { row.body = body; saveDb(db); }
      }
    }
    return { body };
  },
  // ---------- Prompt to Image Generator ----------
  async generateImage(args: { token: string; prompt: string; orientation?: "square" | "landscape" | "portrait" }) {
    const orientation = args.orientation ?? "square";
    const data = await aiCall(args.token, "image", { prompt: args.prompt, orientation });
    const url = String(data.url ?? "");
    if (!url) throw new Error("Image generation returned no image. Please retry.");
    if (sb) {
      const p = await sbProfile();
      const { data: row, error } = await sb.from("generated_images")
        .insert({ user_id: p.id, prompt: args.prompt, orientation, url }).select("*").single();
      if (error || !row) sbErr(error);
      return { image: { id: row.id, prompt: row.prompt, orientation: row.orientation, url: row.url, createdAt: row.created_at } };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const image = { id: nextId(db, "images"), userId: u.id, prompt: args.prompt, orientation, url, createdAt: now() };
    db.images.push(image); saveDb(db);
    const { userId: _drop, ...out } = image;
    return { image: out };
  },
  async listImages(args: { token: string }) {
    if (sb) {
      const p = await sbProfile();
      const { data, error } = await sb.from("generated_images").select("*").eq("user_id", p.id).order("id", { ascending: false }).limit(60);
      if (error) sbErr(error);
      return { images: (data ?? []).map((r: any) => ({ id: r.id, prompt: r.prompt, orientation: r.orientation, url: r.url as string | null, createdAt: r.created_at })) };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    return { images: db.images.filter((i) => i.userId === u.id).sort((a, b) => b.id - a.id).slice(0, 60)
      .map((i) => ({ id: i.id, prompt: i.prompt, orientation: i.orientation, url: i.url as string | null, createdAt: i.createdAt })) };
  },
  async deleteImage(args: { token: string; id: number }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("generated_images").delete().eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.images = db.images.filter((i) => !(i.id === args.id && i.userId === u.id));
    saveDb(db);
    return { ok: true as const };
  },
  // ---------- Stock Publisher (packages + upload-page handoff; no passwords) ----------
  async getStock(args: { token: string }) {
    if (sb) {
      const p = await sbProfile();
      const [{ data: accounts }, { data: packages }] = await Promise.all([
        sb.from("platform_accounts").select("*").eq("user_id", p.id),
        sb.from("stock_packages").select("*").eq("user_id", p.id).order("id", { ascending: false }).limit(50),
      ]);
      return {
        accounts: (accounts ?? []).map((a: any) => ({ platform: a.platform, username: a.username ?? "", profileUrl: a.profile_url ?? "" })),
        packages: (packages ?? []).map((x: any) => ({ id: x.id, title: x.title, description: x.description ?? "", keywords: x.keywords ?? "", category: x.category ?? "", platforms: x.platforms ?? [], status: x.status, createdAt: x.created_at })),
      };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    return {
      accounts: db.platformAccounts.filter((a) => a.userId === u.id).map((a) => ({ platform: a.platform, username: a.username, profileUrl: a.profileUrl })),
      packages: db.stockPackages.filter((x) => x.userId === u.id).sort((a, b) => b.id - a.id).slice(0, 50)
        .map((x) => ({ id: x.id, title: x.title, description: x.description, keywords: x.keywords, category: x.category, platforms: x.platforms, status: x.status, createdAt: x.createdAt })),
    };
  },
  async savePlatformAccount(args: { token: string; platform: string; username?: string; profileUrl?: string }) {
    const username = args.username ?? "";
    const profileUrl = args.profileUrl ? normalizeUrl(args.profileUrl) : "";
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("platform_accounts")
        .upsert({ user_id: p.id, platform: args.platform, username, profile_url: profileUrl }, { onConflict: "user_id,platform" });
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const row = db.platformAccounts.find((a) => a.userId === u.id && a.platform === args.platform);
    if (row) Object.assign(row, { username, profileUrl });
    else db.platformAccounts.push({ userId: u.id, platform: args.platform, username, profileUrl });
    saveDb(db);
    return { ok: true as const };
  },
  async saveStockPackage(args: { token: string; title: string; description?: string; keywords?: string; category?: string; platforms: string[] }) {
    const values = { title: args.title.trim(), description: args.description ?? "", keywords: args.keywords ?? "", category: args.category ?? "", platforms: args.platforms, status: "prepared" };
    if (sb) {
      const p = await sbProfile();
      const { data, error } = await sb.from("stock_packages").insert({ user_id: p.id, ...values }).select("id").single();
      if (error || !data) sbErr(error);
      return { id: data.id as number };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const id = nextId(db, "stockPackages");
    db.stockPackages.push({ id, userId: u.id, ...values, createdAt: now() });
    saveDb(db);
    return { id };
  },
  async updateStockStatus(args: { token: string; id: number; status: string }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("stock_packages").update({ status: args.status }).eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const row = db.stockPackages.find((x) => x.id === args.id && x.userId === u.id);
    if (row) { row.status = args.status; saveDb(db); }
    return { ok: true as const };
  },
  async deleteStockPackage(args: { token: string; id: number }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("stock_packages").delete().eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.stockPackages = db.stockPackages.filter((x) => !(x.id === args.id && x.userId === u.id));
    saveDb(db);
    return { ok: true as const };
  },
  async suggestStockMetadata(args: { token: string; dataBase64: string; mimeType: string; hint?: string }) {
    if (args.mimeType !== "image/jpeg" && args.mimeType !== "image/png")
      throw new Error("Use a JPG or PNG preview image for metadata suggestions.");
    const data = await aiCall(args.token, "stockMetadata", { dataBase64: args.dataBase64, mimeType: args.mimeType, hint: args.hint ?? "" });
    return { title: String(data.title ?? ""), description: String(data.description ?? ""), keywords: (data.keywords ?? []) as string[], category: String(data.category ?? "") };
  },
  // ---------- YouTube Upload (student's own channel, Google OAuth) ----------
  async getYouTube(args: { token: string }) {
    const setup = await api.getSiteSetup({});
    if (sb) {
      const p = await sbProfile();
      const [{ data: channel }, { data: uploads }] = await Promise.all([
        sb.from("youtube_channels").select("*").eq("user_id", p.id).maybeSingle(),
        sb.from("youtube_uploads").select("*").eq("user_id", p.id).order("id", { ascending: false }).limit(50),
      ]);
      return { channelName: channel?.channel_name ?? "", channelUrl: channel?.channel_url ?? "", oauthClientId: setup.youtubeClientId,
        uploads: (uploads ?? []).map((x: any) => ({ id: x.id, title: x.title, description: x.description ?? "", tags: x.tags ?? "", privacy: x.privacy, fileName: x.file_name ?? "", status: x.status, videoId: x.video_id ?? "", createdAt: x.created_at })) };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const channel = db.youtubeChannels.find((c) => c.userId === u.id);
    return { channelName: channel?.channelName ?? "", channelUrl: channel?.channelUrl ?? "", oauthClientId: setup.youtubeClientId,
      uploads: db.youtubeUploads.filter((x) => x.userId === u.id).sort((a, b) => b.id - a.id).slice(0, 50)
        .map((x) => ({ id: x.id, title: x.title, description: x.description, tags: x.tags, privacy: x.privacy, fileName: x.fileName, status: x.status, videoId: x.videoId, createdAt: x.createdAt })) };
  },
  async saveYouTubeChannel(args: { token: string; channelName?: string; channelUrl?: string }) {
    const channelName = args.channelName ?? "";
    const channelUrl = args.channelUrl ? normalizeUrl(args.channelUrl) : "";
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("youtube_channels")
        .upsert({ user_id: p.id, channel_name: channelName, channel_url: channelUrl }, { onConflict: "user_id" });
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    const row = db.youtubeChannels.find((c) => c.userId === u.id);
    if (row) Object.assign(row, { channelName, channelUrl });
    else db.youtubeChannels.push({ userId: u.id, channelName, channelUrl });
    saveDb(db);
    return { ok: true as const };
  },
  async saveYouTubeUpload(args: { token: string; id?: number; title: string; description?: string; tags?: string; privacy?: string; fileName?: string; status?: string; videoId?: string }) {
    const values = { title: args.title.trim(), description: args.description ?? "", tags: args.tags ?? "", privacy: args.privacy ?? "private", fileName: args.fileName ?? "", status: args.status ?? "draft", videoId: args.videoId ?? "" };
    if (sb) {
      const p = await sbProfile();
      const row = { user_id: p.id, title: values.title, description: values.description, tags: values.tags, privacy: values.privacy, file_name: values.fileName, status: values.status, video_id: values.videoId };
      if (args.id) {
        const { error } = await sb.from("youtube_uploads").update(row).eq("id", args.id).eq("user_id", p.id);
        if (error) sbErr(error);
        return { id: args.id };
      }
      const { data, error } = await sb.from("youtube_uploads").insert(row).select("id").single();
      if (error || !data) sbErr(error);
      return { id: data.id as number };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    if (args.id) {
      const row = db.youtubeUploads.find((x) => x.id === args.id && x.userId === u.id);
      if (row) Object.assign(row, values);
      saveDb(db);
      return { id: args.id };
    }
    const id = nextId(db, "youtubeUploads");
    db.youtubeUploads.push({ id, userId: u.id, ...values, createdAt: now() });
    saveDb(db);
    return { id };
  },
  async deleteYouTubeUpload(args: { token: string; id: number }) {
    if (sb) {
      const p = await sbProfile();
      const { error } = await sb.from("youtube_uploads").delete().eq("id", args.id).eq("user_id", p.id);
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb(); const u = localUser(db, args.token);
    db.youtubeUploads = db.youtubeUploads.filter((x) => !(x.id === args.id && x.userId === u.id));
    saveDb(db);
    return { ok: true as const };
  },
  // ---------- site setup (owner) ----------
  async getSiteSetup(_args: Record<string, never>) {
    const envClientId = (import.meta.env.VITE_YOUTUBE_OAUTH_CLIENT_ID as string | undefined) ?? "";
    if (sb) {
      const { data } = await sb.from("site_settings").select("value").eq("key", "youtube_oauth_client_id").maybeSingle();
      let isOwner = false;
      try { const p = await sbProfile(); isOwner = p.is_owner || (!!OWNER_EMAIL && p.email.toLowerCase() === OWNER_EMAIL); } catch { /* visitor */ }
      return { youtubeClientId: (data?.value as string) || envClientId, isOwner };
    }
    const db = loadDb();
    return { youtubeClientId: db.settings["youtube_oauth_client_id"] || envClientId, isOwner: true };
  },
  async setYouTubeClientId(args: { clientId: string }) {
    const clientId = args.clientId.trim();
    if (sb) {
      const p = await sbProfile();
      if (!p.is_owner && !(OWNER_EMAIL && p.email.toLowerCase() === OWNER_EMAIL))
        throw new Error("Only the site owner can change setup. / শুধু ওয়েবসাইটের মালিক setup বদলাতে পারবে।");
      const { error } = await sb.from("site_settings")
        .upsert({ key: "youtube_oauth_client_id", value: clientId }, { onConflict: "key" });
      if (error) sbErr(error);
      return { ok: true as const };
    }
    const db = loadDb();
    db.settings["youtube_oauth_client_id"] = clientId;
    saveDb(db);
    return { ok: true as const };
  },
};
