-- IT Computer City — Supabase database schema
-- Run once: Supabase Dashboard → SQL Editor → New query → paste ALL of
-- this file → Run. Safe to re-run (uses IF NOT EXISTS / DROP POLICY).
--
-- Security model:
--  * Every student row carries user_id = auth.uid().
--  * Row Level Security: a student can read/write ONLY their own rows.
--  * Public exceptions: profiles (name/username/bio), public link groups,
--    and links inside public groups — so /u/username and /g/slug work for
--    visitors without an account. Private groups stay private.
--  * No platform/YouTube passwords are stored anywhere in this schema.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  numeric_id bigint generated always as identity unique,
  name text not null,
  email text not null,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  bio text not null default '',
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.link_groups (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text not null default '',
  icon text not null default 'folder',
  slug text not null unique,
  is_public boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.links (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id bigint references public.link_groups (id) on delete set null,
  url text not null,
  title text not null default '',
  description text not null default '',
  category text not null default 'Other',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.prompt_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default '',
  analysis_json jsonb not null default '{}'::jsonb,
  image_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.prompts (
  id bigint generated always as identity primary key,
  run_id bigint not null references public.prompt_runs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null,
  body text not null,
  sort_order int not null default 0
);

create table if not exists public.generated_images (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  prompt text not null,
  orientation text not null default 'square',
  url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_accounts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in
    ('adobe_stock','vectorstock','shutterstock','freepik','behance')),
  username text not null default '',
  profile_url text not null default '',
  unique (user_id, platform)
);

create table if not exists public.stock_packages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null default '',
  keywords text not null default '',
  category text not null default '',
  platforms jsonb not null default '[]'::jsonb,
  status text not null default 'prepared'
    check (status in ('prepared','submitted','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.youtube_channels (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  channel_name text not null default '',
  channel_url text not null default ''
);

create table if not exists public.youtube_uploads (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null default '',
  tags text not null default '',
  privacy text not null default 'private'
    check (privacy in ('private','unlisted','public')),
  file_name text not null default '',
  status text not null default 'draft'
    check (status in ('draft','uploading','uploaded','failed')),
  video_id text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value text not null default ''
);

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.link_groups enable row level security;
alter table public.links enable row level security;
alter table public.prompt_runs enable row level security;
alter table public.prompts enable row level security;
alter table public.generated_images enable row level security;
alter table public.platform_accounts enable row level security;
alter table public.stock_packages enable row level security;
alter table public.youtube_channels enable row level security;
alter table public.youtube_uploads enable row level security;
alter table public.site_settings enable row level security;

-- profiles: public read (for /u/username), owner-only write.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert
  with check (auth.uid() = id);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- Students cannot promote themselves to owner; only the dashboard
-- (Table Editor, no auth.uid()) can flip is_owner.
create or replace function public.protect_is_owner()
returns trigger language plpgsql as $$
begin
  if new.is_owner is distinct from old.is_owner and auth.uid() is not null then
    raise exception 'is_owner can only be changed from the Supabase dashboard.';
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner before update on public.profiles
  for each row execute function public.protect_is_owner();

-- link_groups: public groups readable by anyone; writes owner-only.
drop policy if exists groups_read on public.link_groups;
create policy groups_read on public.link_groups for select
  using (is_public = true or auth.uid() = user_id);
drop policy if exists groups_write on public.link_groups;
create policy groups_write on public.link_groups for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- links: readable if owner, or inside a public group; writes owner-only.
drop policy if exists links_read on public.links;
create policy links_read on public.links for select using (
  auth.uid() = user_id
  or exists (select 1 from public.link_groups g
             where g.id = links.group_id and g.is_public = true)
);
drop policy if exists links_write on public.links;
create policy links_write on public.links for insert with check (auth.uid() = user_id);
drop policy if exists links_update on public.links;
create policy links_update on public.links for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists links_delete on public.links;
create policy links_delete on public.links for delete using (auth.uid() = user_id);

-- private per-student tables: owner only, no public access at all.
do $$
declare t text;
begin
  foreach t in array array['prompt_runs','prompts','generated_images',
    'platform_accounts','stock_packages','youtube_channels','youtube_uploads']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format(
      'create policy %I on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_owner', t);
  end loop;
end $$;

-- site_settings: public read (YouTube Client ID is a public identifier);
-- write only for the owner profile (set is_owner = true for yourself in
-- Table Editor → profiles after registering; see README).
drop policy if exists settings_read on public.site_settings;
create policy settings_read on public.site_settings for select using (true);
drop policy if exists settings_write on public.site_settings;
create policy settings_write on public.site_settings for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner));

-- Login by username: look up the email for a username without exposing
-- the profiles email column to anonymous listing queries.
create or replace function public.email_for_username(p_username text)
returns text language sql security definer set search_path = public as $$
  select email from public.profiles where username = lower(p_username) limit 1;
$$;
revoke all on function public.email_for_username(text) from public;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- Email privacy: anonymous/authenticated API users may read profile
-- display columns, but never the email column. (Login-by-username goes
-- through email_for_username() above.)
revoke select on public.profiles from anon, authenticated;
grant select (id, numeric_id, name, username, bio, is_owner, created_at)
  on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
