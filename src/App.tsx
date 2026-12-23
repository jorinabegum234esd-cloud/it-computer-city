// IT Computer City — full student website.
// Logo header, student login/register, black dashboard with six modules:
// IT Vector Editor, Student IT Link Hub, Black & White Prompt Generator,
// Prompt to Image, Stock Publisher Agent, YouTube Upload. Bengali/English.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  ImagePlus,
  LayoutDashboard,
  Link2,
  LogOut,
  Package,
  PenTool,
  Settings,
  Sparkles,
  User,
  Youtube,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { FIELDS } from "./fields";

import logoUrl from "./assets/logo.webp";
import { VectorEditor } from "./VectorEditor";
import { LinkCard, LinkHub } from "./LinkHub";
import { PromptGen } from "./PromptGen";
import { ImageGen } from "./ImageGen";
import { Stock } from "./Stock";
import { YouTubeModule } from "./YouTube";
import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  errMsg,
  Field,
  inputCls,
  LangContext,
  Notice,
  SectionTitle,
  type Lang,
} from "./ui";

type User = ApiResponse<typeof api, "me">["user"];
type Module =
  | "dashboard"
  | "vector"
  | "links"
  | "prompts"
  | "images"
  | "stock"
  | "youtube"
  | "public"
  | "setup"
  | "profile";

const MODULES: { id: Module; icon: typeof PenTool; bn: string; en: string; descBn: string; descEn: string }[] = [
  {
    id: "vector",
    icon: PenTool,
    bn: "IT Vector Editor",
    en: "IT Vector Editor",
    descBn: "Bulk Image/Silhouette → EPS (6000×4000 / 6000×3000)",
    descEn: "Bulk Image/Silhouette → EPS (6000×4000 / 6000×3000)",
  },
  {
    id: "links",
    icon: Link2,
    bn: "Student IT Link Hub",
    en: "Student IT Link Hub",
    descBn: "One Student, One Hub, All Links.",
    descEn: "One Student, One Hub, All Links.",
  },
  {
    id: "prompts",
    icon: Sparkles,
    bn: "B&W Prompt Generator",
    en: "B&W Prompt Generator",
    descBn: "এক ছবি থেকে 100টা black & white text prompt",
    descEn: "100 black & white text prompts from one image",
  },
  {
    id: "images",
    icon: ImagePlus,
    bn: "Prompt to Image",
    en: "Prompt to Image",
    descBn: "Prompt দিলে ছবি তৈরি হবে",
    descEn: "Enter a prompt, generate an image",
  },
  {
    id: "stock",
    icon: Package,
    bn: "Stock Publisher",
    en: "Stock Publisher",
    descBn: "Adobe Stock, VectorStock, Shutterstock, Freepik, Behance package",
    descEn: "Adobe Stock, VectorStock, Shutterstock, Freepik, Behance packages",
  },
  {
    id: "youtube",
    icon: Youtube,
    bn: "YouTube Upload",
    en: "YouTube Upload",
    descBn: "নিজের channel-এ এখান থেকে video upload",
    descEn: "Upload videos to your own channel from here",
  },
];

export function App() {
  const [lang, setLang] = useState<Lang>(() =>
    localStorage.getItem("icc-lang") === "en" ? "en" : "bn",
  );
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const [token, setToken] = useState<string>(() => localStorage.getItem("icc-token") ?? "");
  const [publicInitial] = useState<string>(() => {
    const m = window.location.pathname.match(/^\/(u|g)\/([^/]+)\/?$/);
    return m ? `${m[1]}:${decodeURIComponent(m[2] ?? "")}` : "";
  });
  const [module, setModule] = useState<Module>(() => (publicInitial ? "public" : "dashboard"));
  const queryClient = useQueryClient();

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
    enabled: !!token,
    retry: false,
  });

  useEffect(() => {
    localStorage.setItem("icc-lang", lang);
  }, [lang]);
  useEffect(() => {
    if (token && me.error) {
      localStorage.removeItem("icc-token");
      setToken("");
    }
  }, [token, me.error]);

  const user: User | null = me.data?.user ?? null;
  const counts = me.data?.counts;

  const logout = useMutation({
    mutationFn: () => api.logout({ token }),
    onSettled: () => {
      localStorage.removeItem("icc-token");
      setToken("");
      setModule("dashboard");
      queryClient.clear();
    },
  });

  return (
    <LangContext.Provider value={lang}>
      <div className="min-h-screen bg-black text-[var(--text)]">
        
        {/* Header with logo */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-black/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
            <button
              type="button"
              className="flex items-center gap-3 text-left"
              aria-label="IT Computer City — home"
              onClick={() => setModule(user ? "dashboard" : "public")}
            >
              <span className="block overflow-hidden rounded-xl bg-white p-1">
                <img
                  src={logoUrl}
                  alt="IT Computer City logo"
                  className="h-10 w-10 object-contain sm:h-14 sm:w-14"
                />
              </span>
              <span>
                <span className="block text-base leading-tight font-bold whitespace-nowrap sm:text-xl">
                  IT <span className="text-[var(--accent)]">Computer City</span>
                </span>
                <span className="hidden text-xs text-[var(--dim)] sm:block">
                  {t("অনলাইন — Student Tools Platform", "Online — Student Tools Platform")}
                </span>
              </span>
            </button>
            <span className="flex-1" />
            <div className="flex overflow-hidden rounded-lg border border-[var(--border)]" role="group" aria-label="Language">
              {(["bn", "en"] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={lang === l}
                  className={`px-2 py-1.5 text-sm font-bold sm:px-3 ${
                    lang === l ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                  }`}
                  onClick={() => setLang(l)}
                >
                  {l === "bn" ? "বাংলা" : "EN"}
                </button>
              ))}
            </div>
            {user ? (
              <>
                <button
                  type="button"
                  className={btnSmall}
                  onClick={() => setModule("profile")}
                  aria-label={t("আমার Profile", "My profile")}
                >
                  <User size={16} aria-hidden />
                  <span className="hidden sm:inline">{user.name}</span>
                </button>
                <button
                  type="button"
                  className={btnSmall}
                  onClick={() => logout.mutate()}
                  aria-label={t("Log out", "Log out")}
                >
                  <LogOut size={16} aria-hidden />
                  <span className="hidden sm:inline">{t("Log out", "Log out")}</span>
                </button>
              </>
            ) : null}
          </div>
          {user ? (
            <nav
              className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2"
              aria-label={t("মডিউল", "Modules")}
            >
              <NavBtn
                active={module === "dashboard"}
                icon={LayoutDashboard}
                label={t("Dashboard", "Dashboard")}
                onClick={() => setModule("dashboard")}
              />
              {MODULES.map((m) => (
                <NavBtn
                  key={m.id}
                  active={module === m.id}
                  icon={m.icon}
                  label={lang === "bn" ? m.bn : m.en}
                  onClick={() => setModule(m.id)}
                />
              ))}
              <NavBtn
                active={module === "public"}
                icon={Globe}
                label={t("Public Profile", "Public Profile")}
                onClick={() => setModule("public")}
              />
              <NavBtn
                active={module === "setup"}
                icon={Settings}
                label={t("Setup", "Setup")}
                onClick={() => setModule("setup")}
              />
            </nav>
          ) : null}
        </header>

        <main className="mx-auto max-w-7xl px-4 pt-5 pb-16">
          {!token || !user ? (
            module === "public" ? (
              <PublicLookup initialUsername={publicInitial} onBack={() => setModule("dashboard")} />
            ) : (
              <AuthScreen
                onLogin={(newToken) => {
                  localStorage.setItem("icc-token", newToken);
                  setToken(newToken);
                  setModule("dashboard");
                }}
                onPublic={() => setModule("public")}
                loading={!!token && me.isPending}
              />
            )
          ) : module === "dashboard" ? (
            <Dashboard
              user={user}
              counts={counts}
              onOpen={setModule}
            />
          ) : module === "vector" ? (
            <VectorEditor />
          ) : module === "links" ? (
            <LinkHub token={token} username={user.username} />
          ) : module === "prompts" ? (
            <PromptGen token={token} />
          ) : module === "images" ? (
            <ImageGen token={token} />
          ) : module === "stock" ? (
            <Stock token={token} />
          ) : module === "youtube" ? (
            <YouTubeModule token={token} />
          ) : module === "public" ? (
            <PublicLookup initialUsername={user.username} />
          ) : module === "setup" ? (
            <SetupPage />
          ) : (
            <ProfilePage token={token} user={user} />
          )}
        </main>

        <footer className="border-t border-[var(--border)] bg-black px-4 py-6 text-center text-sm text-[var(--dim)]">
          <img src={logoUrl} alt="" className="mx-auto mb-2 h-14 w-14 rounded-xl bg-white object-contain p-1" />
          <p className="font-bold text-[var(--text)]">
            IT <span className="text-[var(--accent)]">Computer City</span> Online
          </p>
          <p>{t("শেখো, ডিজাইন করো, প্রকাশ করো — সব এক ওয়েবসাইটে।", "Learn, design, publish — all in one website.")}</p>
        </footer>
      </div>
    </LangContext.Provider>
  );
}

function NavBtn({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof PenTool;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
      }`}
    >
      <Icon size={15} aria-hidden /> {label}
    </button>
  );
}

function AuthScreen({
  onLogin,
  onPublic,
  loading,
}: {
  onLogin: (token: string) => void;
  onPublic: () => void;
  loading: boolean;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [lang] = useState<Lang>(() => (localStorage.getItem("icc-lang") === "en" ? "en" : "bn"));
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);

  const register = useMutation({
    mutationFn: () => api.register({ name, email, username, password }),
    onSuccess: (res) => onLogin(res.token),
    onError: (e) => setError(errMsg(e)),
  });
  const login = useMutation({
    mutationFn: () => api.login({ identifier, password }),
    onSuccess: (res) => onLogin(res.token),
    onError: (e) => setError(errMsg(e)),
  });
  const busy = register.isPending || login.isPending || loading;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="grid items-center gap-6 py-4 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <span className="inline-block overflow-hidden rounded-3xl bg-white p-2">
            <img src={logoUrl} alt="IT Computer City logo" className="h-44 w-44 object-contain sm:h-56 sm:w-56" />
          </span>
          <h1 className="mt-4 text-3xl font-bold sm:text-4xl">
            IT <span className="text-[var(--accent)]">Computer City</span>
          </h1>
          <p className="mt-2 text-[var(--dim)]">
            {t(
              "প্রতিটা student-এর নিজের account — Vector Editor, Link Hub, Prompt Generator, Image Generator, Stock Publisher আর YouTube Upload, সব এক ওয়েবসাইটে।",
              "Every student gets their own account — Vector Editor, Link Hub, Prompt Generator, Image Generator, Stock Publisher and YouTube Upload, all in one website.",
            )}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-left sm:grid-cols-3">
            {MODULES.map((m) => (
              <div key={m.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <m.icon size={20} className="text-[var(--accent)]" aria-hidden />
                <p className="mt-1 text-sm font-bold">{lang === "bn" ? m.bn : m.en}</p>
              </div>
            ))}
          </div>
        </div>

        <form
          className={cardCls}
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (mode === "register") {
              if (!name.trim() || !email.trim() || !username.trim() || password.length < 6) {
                setError(
                  t(
                    "সব ঘর পূরণ করো; password কমপক্ষে 6 অক্ষর।",
                    "Fill every field; password at least 6 characters.",
                  ),
                );
                return;
              }
              register.mutate();
            } else {
              if (!identifier.trim() || !password) {
                setError(t("Email/username আর password দাও।", "Enter email/username and password."));
                return;
              }
              login.mutate();
            }
          }}
        >
          <div className="mb-4 flex overflow-hidden rounded-lg border border-[var(--border)]" role="tablist" aria-label="Auth">
            {(
              [
                ["login", t("Log in", "Log in")],
                ["register", t("Register", "Register")],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`flex-1 px-3 py-2.5 font-bold ${
                  mode === m ? "bg-[var(--accent)] text-white" : "bg-black text-[var(--dim)]"
                }`}
                onClick={() => setMode(m)}
              >
                {label}
              </button>
            ))}
          </div>
          {error ? (
            <div className="mb-3">
              <Notice kind="error">{error}</Notice>
            </div>
          ) : null}
          <div className="grid gap-3">
            {mode === "register" ? (
              <>
                <Field label={t("তোমার নাম *", "Your name *")}>
                  <input {...FIELDS.register.name} aria-label="Name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </Field>
                <Field label="Email *">
                  <input {...FIELDS.register.email} aria-label="Email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </Field>
                <Field label={t("Username * (public profile: /u/username)", "Username * (public profile: /u/username)")}>
                  <input
                    {...FIELDS.register.username}
                    aria-label="Username"
                    className={inputCls}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="rahim"
                    autoComplete="username"
                  />
                </Field>
              </>
            ) : (
              <Field label={t("Email অথবা Username *", "Email or Username *")}>
                <input
                  {...FIELDS.login.identifier}
                  aria-label="Email or username"
                  className={inputCls}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                />
              </Field>
            )}
            <Field label={t("Password *", "Password *")}>
              <input
                {...FIELDS.register.password}
                aria-label="Password"
                type="password"
                className={inputCls}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
              />
            </Field>
            <button type="submit" className={`${btnPrimary} w-full py-3`} disabled={busy}>
              {busy
                ? t("অপেক্ষা করো…", "Please wait…")
                : mode === "register"
                  ? t("Account তৈরি করো", "Create account")
                  : t("Log in করো", "Log in")}
            </button>
            <button type="button" className={`${btnCls} w-full`} onClick={onPublic}>
              <Globe size={16} aria-hidden />
              {t("Account ছাড়া Public Profile দেখো", "View a public profile without an account")}
            </button>
            <p className="text-xs text-[var(--dim)]">
              {t(
                "প্রতিটা student-এর data আলাদা ও private। Password hash করে সেভ হয়, কখনো plain text-এ নয়।",
                "Each student's data is separate and private. Passwords are hashed, never stored in plain text.",
              )}
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

function Dashboard({
  user,
  counts,
  onOpen,
}: {
  user: User;
  counts?: ApiResponse<typeof api, "me">["counts"];
  onOpen: (m: Module) => void;
}) {
  const [lang] = useState<Lang>(() => (localStorage.getItem("icc-lang") === "en" ? "en" : "bn"));
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const stats: [string, number][] = [
    [t("Links", "Links"), counts?.links ?? 0],
    [t("Groups", "Groups"), counts?.groups ?? 0],
    [t("Prompt generations", "Prompt generations"), counts?.promptRuns ?? 0],
    [t("Generated images", "Generated images"), counts?.images ?? 0],
    [t("Stock packages", "Stock packages"), counts?.stockPackages ?? 0],
    [t("YouTube uploads", "YouTube uploads"), counts?.youtubeUploads ?? 0],
  ];
  return (
    <div>
      <SectionTitle
        sub={t(
          `তোমার public profile: /u/${user.username} — নিচের যেকোনো tool খোলো।`,
          `Your public profile: /u/${user.username} — open any tool below.`,
        )}
      >
        {t(`স্বাগতম, ${user.name}!`, `Welcome, ${user.name}!`)}
      </SectionTitle>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className={cardCls}>
            <p className="text-3xl font-bold tabular-nums">{value}</p>
            <p className="text-sm text-[var(--dim)]">{label}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)]"
            onClick={() => onOpen(m.id)}
          >
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--accent)] text-white">
              <m.icon size={24} aria-hidden />
            </span>
            <span className="mt-3 block text-lg font-bold">{lang === "bn" ? m.bn : m.en}</span>
            <span className="mt-1 block text-sm text-[var(--dim)]">
              {lang === "bn" ? m.descBn : m.descEn}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PublicLookup({
  initialUsername = "",
  onBack,
}: {
  initialUsername?: string;
  onBack?: () => void;
}) {
  const [lang] = useState<Lang>(() => (localStorage.getItem("icc-lang") === "en" ? "en" : "bn"));
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const [input, setInput] = useState(initialUsername);
  const [query, setQuery] = useState(initialUsername);
  const isGroup = query.includes("-") && query.startsWith("g:");
  const profile = useQuery({
    queryKey: ["publicProfile", query],
    queryFn: () => api.publicProfile({ username: query.replace(/^u:/, "") }),
    enabled: !!query && !isGroup,
  });
  const group = useQuery({
    queryKey: ["publicGroup", query],
    queryFn: () => api.publicGroup({ slug: query.replace(/^g:/, "") }),
    enabled: !!query && isGroup,
  });

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle
        sub={t(
          "Username দিলে public profile (/u/name), আর g:username-group দিলে public group (/g/...) দেখাবে। Account লাগবে না।",
          "Enter a username for a public profile (/u/name), or g:username-group for a public group (/g/...). No account needed.",
        )}
      >
        {t("Public Profile / Group", "Public Profile / Group")}
      </SectionTitle>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(input.trim().toLowerCase().replace(/^\/(u|g)\//, "$1:"));
        }}
      >
        <input
          aria-label={t("Username অথবা g:group-slug", "Username or g:group-slug")}
          className={inputCls}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="rahim  /  g:rahim-my-ai-tools"
        />
        <button type="submit" className={btnPrimary}>
          {t("দেখো", "View")}
        </button>
        {onBack ? (
          <button type="button" className={btnCls} onClick={onBack}>
            {t("ফিরে যাও", "Back")}
          </button>
        ) : null}
      </form>

      {query && !isGroup ? (
        profile.isPending ? (
          <p className="mt-4 text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>
        ) : profile.error ? (
          <div className="mt-4">
            <Notice kind="error">{errMsg(profile.error)}</Notice>
          </div>
        ) : !profile.data.found ? (
          <div className="mt-4">
            <Notice kind="info">{t("এই username-এর কোনো student পাওয়া যায়নি।", "No student with this username.")}</Notice>
          </div>
        ) : (
          <div className="mt-5">
            <div className={`${cardCls} text-center`}>
              <span className="inline-block overflow-hidden rounded-2xl bg-white p-1">
                <img src={logoUrl} alt="" className="h-16 w-16 object-contain" />
              </span>
              <h3 className="mt-2 text-2xl font-bold">{profile.data.name}</h3>
              <p className="text-[var(--dim)]">/u/{profile.data.username}</p>
              {profile.data.bio ? <p className="mt-1">{profile.data.bio}</p> : null}
              <p className="mt-1 text-sm text-[var(--dim)]">One Student, One Hub, All Links.</p>
            </div>
            <div className="mt-4 grid gap-4">
              {profile.data.groups.map((g) => (
                <section key={g.id} className={cardCls}>
                  <h4 className="font-bold">{g.name}</h4>
                  {g.description ? <p className="text-sm text-[var(--dim)]">{g.description}</p> : null}
                  <p className="text-xs text-[var(--dim)]">/g/{g.slug}</p>
                  <div className="mt-3 grid gap-2">
                    {g.links.map((link) => (
                      <LinkCard key={link.id} link={link} />
                    ))}
                    {!g.links.length ? (
                      <p className="text-sm text-[var(--dim)]">{t("কোনো লিংক নেই।", "No links.")}</p>
                    ) : null}
                  </div>
                </section>
              ))}
              {!profile.data.groups.length ? (
                <p className="text-[var(--dim)]">
                  {t("এই student এখনো কোনো public group শেয়ার করেনি।", "This student has not shared any public group yet.")}
                </p>
              ) : null}
            </div>
          </div>
        )
      ) : null}

      {query && isGroup ? (
        group.isPending ? (
          <p className="mt-4 text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>
        ) : group.error ? (
          <div className="mt-4">
            <Notice kind="error">{errMsg(group.error)}</Notice>
          </div>
        ) : !group.data.found || !group.data.group ? (
          <div className="mt-4">
            <Notice kind="info">{t("এই public group পাওয়া যায়নি (private হতে পারে)।", "Public group not found (it may be private).")}</Notice>
          </div>
        ) : (
          <section className={`${cardCls} mt-5`}>
            <h3 className="text-xl font-bold">{group.data.group.name}</h3>
            <p className="text-sm text-[var(--dim)]">
              {group.data.ownerName} · /u/{group.data.ownerUsername} · /g/{group.data.group.slug}
            </p>
            {group.data.group.description ? <p className="mt-1">{group.data.group.description}</p> : null}
            <div className="mt-3 grid gap-2">
              {group.data.group.links.map((link) => (
                <LinkCard key={link.id} link={link} />
              ))}
            </div>
          </section>
        )
      ) : null}
    </div>
  );
}

function ProfilePage({ token, user }: { token: string; user: User }) {
  const [lang] = useState<Lang>(() => (localStorage.getItem("icc-lang") === "en" ? "en" : "bn"));
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.updateProfile({ token, name, bio }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me", token] });
      setNotice(t("Profile সেভ হয়েছে ✓", "Profile saved ✓"));
    },
    onError: (e) => setError(errMsg(e)),
  });
  return (
    <div className="mx-auto max-w-xl">
      <SectionTitle>{t("আমার Profile", "My Profile")}</SectionTitle>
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
        className={`${cardCls} grid gap-3`}
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="text-center">
          <span className="inline-block overflow-hidden rounded-2xl bg-white p-1">
            <img src={logoUrl} alt="" className="h-20 w-20 object-contain" />
          </span>
          <p className="mt-2 font-bold">{user.name}</p>
          <p className="text-sm text-[var(--dim)]">
            {user.email} · /u/{user.username}
          </p>
        </div>
        <Field label={t("নাম", "Name")}>
          <input {...FIELDS.updateProfile.name} aria-label="Profile name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t("Bio", "Bio")}>
          <textarea {...FIELDS.updateProfile.bio} aria-label="Profile bio" className={`${inputCls} min-h-20`} value={bio} onChange={(e) => setBio(e.target.value)} />
        </Field>
        <button type="submit" className={btnPrimary} disabled={save.isPending}>
          {t("সেভ করো", "Save")}
        </button>
      </form>
    </div>
  );
}

function SetupPage() {
  const [lang] = useState<Lang>(() => (localStorage.getItem("icc-lang") === "en" ? "en" : "bn"));
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const setup = useQuery({ queryKey: ["siteSetup"], queryFn: () => api.getSiteSetup({}) });
  const queryClient = useQueryClient();
  const [clientId, setClientId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.setYouTubeClientId({ clientId: clientId ?? setup.data?.youtubeClientId ?? "" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["siteSetup"] });
      setNotice(t("YouTube OAuth Client ID সেভ হয়েছে ✓", "YouTube OAuth Client ID saved ✓"));
    },
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle
        sub={t(
          "কোন integration চালু আছে, আর owner-কে কী setup করতে হবে — সব এখানে।",
          "Which integrations are live, and what the owner must set up — all here.",
        )}
      >
        {t("Setup ও Integration Status", "Setup & Integration Status")}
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

      <div className="grid gap-4">
        <section className={cardCls}>
          <h3 className="font-bold">YouTube Upload (Google OAuth)</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {setup.data?.youtubeClientId
              ? t("Status: চালু আছে ✓ — student-রা নিজের channel-এ সরাসরি upload করতে পারবে।", "Status: live ✓ — students can upload directly to their own channels.")
              : t("Status: setup দরকার — Client ID বসালে সরাসরি upload চালু হবে।", "Status: setup needed — add a Client ID to enable direct upload.")}
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-[var(--dim)]">
            <li>{t("Google Cloud Console-এ project বানাও, YouTube Data API v3 enable করো।", "Create a Google Cloud project and enable YouTube Data API v3.")}</li>
            <li>{t("OAuth consent screen সাজাও (External), scope: youtube.upload।", "Configure the OAuth consent screen (External), scope: youtube.upload.")}</li>
            <li>{t("Credentials → OAuth Client ID (Web application) বানাও; এই website-এর origin Authorized JavaScript origins-এ যোগ করো।", "Credentials → create an OAuth Client ID (Web application); add this website's origin to Authorized JavaScript origins.")}</li>
            <li>{t("Client ID-টা নিচে বসিয়ে সেভ করো। এটা public identifier, secret নয়। Client Secret কখনো এখানে বসাবে না।", "Paste the Client ID below and save. It is a public identifier, not a secret. Never paste a Client Secret here.")}</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              {...FIELDS.setYouTubeClientId.clientId} aria-label="Google OAuth Client ID"
              className={`${inputCls} min-w-64 flex-1`}
              placeholder="xxxx.apps.googleusercontent.com"
              value={clientId ?? setup.data?.youtubeClientId ?? ""}
              onChange={(e) => setClientId(e.target.value)}
            />
            <button type="button" className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
              {t("সেভ করো", "Save")}
            </button>
          </div>
          {setup.data && !setup.data.isOwner ? (
            <p className="mt-2 text-xs text-[var(--dim)]">
              {t("Supabase mode-এ owner email (VITE_OWNER_EMAIL) দিয়ে login করা account-ই এটা বদলাতে পারবে; local/demo mode-এ এই browser-এ সেভ হয়।", "In Supabase mode only the owner-email account (VITE_OWNER_EMAIL) can change this; in local/demo mode it saves in this browser.")}
            </p>
          ) : null}
        </section>

        <section className={cardCls}>
          <h3 className="font-bold">Stock Publisher (Adobe Stock / VectorStock / Shutterstock / Freepik / Behance)</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t(
              "Status: package builder চালু আছে ✓ — প্রতিটা platform-এর নিয়ম অনুযায়ী ZIP + metadata তৈরি হয়, upload page এক ক্লিকে খোলে। এই platform-গুলো বাইরের website-কে সরাসরি submit করতে দেয় না (কারো API নেই, কারো FTP/SFTP শুধু approved contributor-দের জন্য), তাই student নিজের account-এ login করে submit চাপবে। কারো password এখানে সেভ হয় না। ভবিষ্যতে FTP auto-submit চাইলে প্রতিটা student-এর FTP credentials নিরাপদ vault-এ রাখতে হবে — plain text-এ কখনো নয়।",
              "Status: package builder is live ✓ — ZIP + metadata per platform rules, upload page opens in one click. These platforms don't let outside websites submit directly (some have no API, FTP/SFTP is for approved contributors), so the student logs into their own account and presses submit. No passwords are stored here. Future FTP auto-submit would need each student's FTP credentials in a secure vault — never plain text.",
            )}
          </p>
        </section>

        <section className={cardCls}>
          <h3 className="font-bold">{t("AI Tools (Prompt Generator + Image Generator)", "AI Tools (Prompt Generator + Image Generator)")}</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t(
              "Vercel-এ deploy করে OPENAI_API_KEY environment variable বসালে চালু হবে। AI server-side (/api/ai) চলে, key browser-এ যায় না। শুধু GitHub Pages-এ AI চলবে না।",
              "Deploy on Vercel and set the OPENAI_API_KEY environment variable to enable. AI runs server-side (/api/ai); the key never reaches the browser. AI does not run on GitHub Pages alone.",
            )}
          </p>
        </section>

        <section className={cardCls}>
          <h3 className="font-bold">{t("GitHub / নিজের hosting-এ নেওয়া", "GitHub / your own hosting")}</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t(
              "Project-এর README.md-তে structure, environment variable আর deployment note দেওয়া আছে। GitHub Pages একা secure login/database দিতে পারে না — নিজের hosting-এ নিলে Supabase-এর মতো backend লাগবে (README দেখো)।",
              "The project README.md documents structure, environment variables and deployment. GitHub Pages alone cannot provide secure login/database — self-hosting needs a backend like Supabase (see README).",
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
