# IT Computer City Online — Student Tools Platform

কালো theme-এর ফুল ওয়েবসাইট, প্রতিটা student-এর আলাদা account সহ।
Black-theme website with a separate account for every student.

## ভেতরে যা আছে / Modules

1. **IT Vector Editor**
   - Bulk Image to EPS Converter — Image Trace style panel (threshold,
     Black & White / Color, preview, Expand), 10–20 white-background
     JPG/PNG, background removal, vectorize, EPS **6000×4000 / 6000×3000**,
     নিজের দেওয়া file name, individual EPS/SVG/PNG + ZIP (EPS + JPG).
   - Bulk Silhouette to EPS Bundle — up to 10 black silhouettes (বা এক
     শিটের সব silhouette আলাদা করে), white background removal, vector
     trace, artboard-এ **drag & drop, resize, spacing**, প্রতিটা আলাদা
     editable group, EPS preview, একটা combined EPS + individual EPS + ZIP.
   - Open-source only, সব browser-এই চলে — কোনো server লাগে না।
2. **Student IT Link Hub** — "One Student, One Hub, All Links."
   Link add/edit/delete/reorder, title/description/category, auto favicon,
   public/private group (icon সহ), public profile `/u/username`, group
   `/g/username-group`, bulk import (এক লাইনে এক URL, save-এর আগে edit),
   dashboard counter.
3. **Black & White Design Prompt Generator** — একটা reference image
   upload করলে AI analyze করে 10 category-তে ~100টা unique English
   **text prompt** (ছবি তৈরি হয় না)। প্রতিটা prompt-এ pure black
   (#000000) artwork, pure white (#FFFFFF) background, 2000×2000।
   Copy / copy-all, TXT/CSV download, regenerate all/one, search, filter.
   Interface বাংলা + English.
4. **Prompt to Image Generator** — prompt দিলে ছবি, student-এর gallery.
5. **Stock Publisher** — Adobe Stock, VectorStock (**EPS + JPG এক ZIP-এ**),
   Shutterstock, Freepik, Behance: platform অনুযায়ী package + title/
   keywords/metadata, এক ক্লিকে upload page। কারো password সেভ হয় না;
   platform-গুলো বাইরের website-কে সরাসরি submit করতে দেয় না, তাই
   student নিজের account-এ submit চাপবে।
6. **YouTube Upload** — student নিজের channel Google OAuth দিয়ে connect
   করে, অন্য জায়গায় বানানো video এখান থেকে title/description/tags/
   privacy দিয়ে upload (progress + error handling সহ)।

Design: black website, black inner sections, লাল/কালো logo, বাংলা/English
toggle, responsive (desktop/tablet/mobile).

---

## ⚠️ আগে এটা বোঝো / Read this first

**শুধু GitHub Pages-এ ফুল ওয়েবসাইট চলবে না।** GitHub Pages শুধু static
file দেয় — secure login, database, AI key রাখার server ওখানে নেই।

সঠিক সাজানো হলো:

| অংশ | কোথায় চলবে |
|---|---|
| কোড | **GitHub repository** (এই package-টাই upload করবে) |
| Website hosting + AI server (`/api/ai`) | **Vercel** (free) — GitHub repo connect করলেই deploy |
| Student login + database | **Supabase** (free) — `supabase/schema.sql` চালালেই তৈরি |
| Vector Editor, Link Hub UI, Stock package, YouTube OAuth | Browser-এই চলে |

GitHub Pages-এও site খুলবে, কিন্তু তখন **local/demo mode**: account ও data
শুধু ওই browser-এ থাকবে, AI চলবে না, public link অন্যের কাছে কাজ করবে
না। আসল student-দের জন্য Vercel + Supabase setup করতেই হবে (নিচে ধাপে
ধাপে দেওয়া আছে, মোটামুটি ২০–৩০ মিনিটের কাজ)।

---

## ধাপ ১: GitHub repository বানিয়ে upload / Create repo & upload

1. [github.com](https://github.com)-এ login করে উপরে ডানদিকে **+** →
   **New repository**।
2. Repository name দাও, যেমন `it-computer-city`। **Public** বা
   **Private** যেকোনোটা (Vercel দুটোতেই connect হয়)। README/.gitignore
   add করার checkbox গুলো **খালি রাখো** (package-এই আছে)।
   **Create repository** চাপো।
3. এই ZIP file-টা computer-এ **extract/unzip** করো।
4. Repository পেজে **uploading an existing file** link-এ click করো
   (অথবা **Add file → Upload files**)।
5. Extract করা folder-এর **ভেতরের সব file ও folder** একসাথে drag করে
   upload box-এ ছাড়ো। ⚠️ Folder-টা নিজে নয়, **ভেতরের সবকিছু** —
   যাতে repository-র root-এ `index.html`, `package.json`, `src/`,
   `api/`, `supabase/`, `README.md` থাকে।
6. নিচে **Commit changes** চাপো। শেষ — কোড GitHub-এ উঠে গেছে।

> কোনো secret key (API key, password) GitHub-এ upload করবে না। Key
> বসানোর জায়গা শুধু Vercel/Supabase-এর settings (ধাপ ৩)।

## ধাপ ২: Supabase database / Student login + database

1. [supabase.com](https://supabase.com)-এ account খুলে **New project**
   বানাও (name: `it-computer-city`, কাছের region বেছে নাও, database
   password শক্ত করে রাখো — এটা কোথাও upload করবে না)।
2. Project তৈরি হলে বামদিকে **SQL Editor** → **New query**।
3. এই package-এর `supabase/schema.sql` file-টা খুলে **পুরোটা copy**
   করে SQL Editor-এ paste করে **Run** চাপো। এতে profiles, link groups,
   links, prompt history, images, stock, YouTube — সব table আর
   Row Level Security তৈরি হবে (প্রতিটা student শুধু নিজের data
   দেখতে/বদলাতে পারবে; public group/profile visitor-রা দেখতে পারবে)।
4. **Authentication → Providers → Email**: চাইলে "Confirm email" বন্ধ
   করে দাও, তাহলে student register করেই সরাসরি login পাবে। চালু রাখলে
   student-কে email confirm করতে হবে।
5. **Project Settings → API** থেকে দুটো জিনিস copy করে রাখো:
   - **Project URL** → `VITE_SUPABASE_URL` আর `SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY` আর `SUPABASE_ANON_KEY`
   - ⚠️ **service_role key কখনো ব্যবহার/upload করবে না।**
6. Website চালু হওয়ার পর নিজে একটা account register করে, Supabase
   **Table Editor → profiles**-এ তোমার row-তে `is_owner` = `true` করে
   দাও। তাহলেই তুমি website-এর Setup page থেকে YouTube Client ID
   বসাতে পারবে।

## ধাপ ৩: Vercel-এ deploy + API key বসানো / Deploy on Vercel

1. [vercel.com](https://vercel.com)-এ **Continue with GitHub** দিয়ে
   login করো।
2. **Add New → Project** → তোমার `it-computer-city` repository
   **Import** করো। Framework preset: **Vite** (নিজে ধরে নেবে)।
   Build command / output folder বদলানোর দরকার নেই।
3. Deploy চাপার আগে **Environment Variables** অংশে একে একে বসাও
   (`.env.example` file-এ তালিকা আছে):

   | Name | Value কোথা থেকে পাবে |
   |---|---|
   | `VITE_SUPABASE_URL` | Supabase Project URL (ধাপ ২.৫) |
   | `VITE_SUPABASE_ANON_KEY` | Supabase anon public key |
   | `SUPABASE_URL` | একই Project URL |
   | `SUPABASE_ANON_KEY` | একই anon key |
   | `VITE_OWNER_EMAIL` | তোমার নিজের email |
   | `OPENAI_API_KEY` | [platform.openai.com](https://platform.openai.com) → API keys → Create new secret key |
   | `VITE_YOUTUBE_OAUTH_CLIENT_ID` | ধাপ ৪ (পরে বসালেও চলবে) |

4. **Deploy** চাপো। ১–২ মিনিটে তোমার website link তৈরি:
   `https://it-computer-city-xxxx.vercel.app`
5. পরে environment variable বদলালে **Deployments → ⋯ → Redeploy**
   করতে হবে, নাহলে নতুন value কাজ করবে না।
6. GitHub repository-তে নতুন code push/upload করলেই Vercel নিজে
   নিজে আবার deploy করে দেবে।

## ধাপ ৪: YouTube upload চালু করা / YouTube OAuth setup

Student-রা নিজের channel-এ upload করবে; তোমাকে শুধু একবার Google
OAuth Client ID বানাতে হবে (এটা public identifier, secret নয়):

1. [console.cloud.google.com](https://console.cloud.google.com)-এ
   project বানাও → **APIs & Services → Library** → **YouTube Data
   API v3** → **Enable**।
2. **OAuth consent screen**: External, app name `IT Computer City`,
   scope যোগ করো `https://www.googleapis.com/auth/youtube.upload`।
   App publish না করলে শুধু test user-রা upload করতে পারবে —
   student-দের email test user-এ যোগ করো, অথবা app publish/verify
   করো (Google review লাগতে পারে)।
3. **Credentials → Create credentials → OAuth Client ID → Web
   application**। **Authorized JavaScript origins**-এ তোমার website
   origin যোগ করো, যেমন `https://it-computer-city-xxxx.vercel.app`
   (নিজের domain থাকলে সেটাও)।
4. তৈরি হওয়া **Client ID** (`xxxx.apps.googleusercontent.com`) copy
   করে হয় Vercel-এ `VITE_YOUTUBE_OAUTH_CLIENT_ID` হিসেবে বসাও,
   অথবা website-এ owner account দিয়ে login করে **Setup** page-এ
   paste করে save করো।
5. ⚠️ **Client Secret কখনো website/repo-তে বসাবে না** — লাগেও না।

## ধাপ ৫ (ঐচ্ছিক): শুধু GitHub Pages-এ demo / GitHub Pages demo

Repository → **Settings → Pages → Build and deployment → Source:
GitHub Actions** বেছে নাও, তারপর **Actions** tab → "Deploy demo to
GitHub Pages" → **Run workflow**। অথবা সহজ পথ: Vercel-এর link-টাই
সবাইকে দাও।
Pages-এ চালালে site **local/demo mode**-এ চলবে (data শুধু নিজের
browser-এ, AI নেই)। Vector Editor আর Stock package builder demo
mode-এও পুরোপুরি কাজ করে।

## কোনটা কোথায় কাজ করে / What works where

| Feature | GitHub Pages (demo) | Vercel + Supabase (আসল) |
|---|---|---|
| IT Vector Editor (EPS/ZIP) | ✅ | ✅ |
| Student register/login | শুধু এই browser-এ | ✅ সব device-এ |
| Link Hub + public `/u/` `/g/` | শুধু এই browser-এ | ✅ সবার জন্য link |
| B&W Prompt Generator (AI) | ❌ | ✅ (`OPENAI_API_KEY` লাগবে) |
| Prompt to Image (AI) | ❌ | ✅ (`OPENAI_API_KEY` লাগবে) |
| Stock Publisher package/ZIP | ✅ | ✅ |
| YouTube direct upload | Client ID বসালে ✅ | ✅ |

## Project structure

```
index.html                  website entry
src/
  App.tsx                   header/logo, login, dashboard, public page, Setup
  VectorEditor.tsx          IT Vector Editor UI
  vector.ts                 tracing engine (EPS/SVG/ZIP writers)
  LinkHub.tsx               Student IT Link Hub
  PromptGen.tsx             Black & White Prompt Generator
  ImageGen.tsx              Prompt to Image
  Stock.tsx                 Stock Publisher
  YouTube.tsx               YouTube Upload (Google OAuth)
  api.ts                    data layer: Supabase mode / local demo mode
  assets/logo.webp          IT Computer City logo
api/ai.js                   Vercel serverless AI function (key server-side)
supabase/schema.sql         database tables + Row Level Security
.env.example                সব environment variable-এর তালিকা
vercel.json                 /u/username ও /g/slug routing
```

## Local-এ চালানো / Run locally (optional)

```bash
npm install
cp .env.example .env   # নিজের value বসাও (commit করবে না)
npm run dev
```

## Security notes

- Student password Supabase Auth-এ hashed থাকে; local/demo mode-এ
  PBKDF2 (100k iteration, per-user salt) দিয়ে browser-এ hashed থাকে,
  plain text কখনো নয়।
- প্রতিটা student-এর data আলাদা: Supabase Row Level Security দিয়ে
  একজন অন্যের profile/group/link/prompt/image/stock/YouTube data
  দেখতে বা বদলাতে পারে না। Public শুধু public group ও তার link।
- AI key (`OPENAI_API_KEY`) শুধু Vercel server-এ; browser-এ যায় না।
- Stock platform / YouTube password কখনো চাওয়া বা সেভ করা হয় না।
  YouTube sign-in Google-এর নিজের page-এ OAuth দিয়ে হয়।
- Secret key ভুল করে GitHub-এ উঠে গেলে সঙ্গে সঙ্গে ওই key
  revoke/rotate করো — history থেকে মুছলেই নিরাপদ হয় না।
