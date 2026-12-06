-- Harbor: AI Family Document Manager. Run this whole file once in Supabase > SQL Editor.
-- Safe to run again: it only creates what is missing.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Usernames (one profile per login; the email itself stays in Supabase Auth)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Builds the profile automatically when someone signs up (email or Google).
-- If the name is taken, a number is added so sign-up never fails.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base      text;
  candidate text;
  tries     int := 0;
begin
  base := regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1), 'user'), '[^A-Za-z0-9_]', '', 'g');
  if length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 20);
  candidate := base;
  while exists (select 1 from public.profiles where lower(username) = lower(candidate)) and tries < 20 loop
    tries := tries + 1;
    candidate := left(base, 15) || (floor(random() * 9000) + 1000)::int::text;
  end loop;
  insert into public.profiles (id, username) values (new.id, candidate) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up form ask "is this username free?" before the account exists.
create or replace function public.username_available(p_username text) returns boolean
language sql security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(p_username));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Family data
-- ---------------------------------------------------------------------------
create table if not exists public.families (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null unique references auth.users (id) on delete cascade,  -- one Family Space per account
  name       text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  relation   text not null check (char_length(relation) between 1 and 40),
  created_at timestamptz not null default now()
);
create index if not exists members_family_idx on public.members (family_id);

create table if not exists public.documents (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  member_id   uuid not null references public.members (id) on delete cascade,
  doc_type    text not null check (char_length(doc_type) between 1 and 60),
  category    text not null default 'other' check (category in ('gov', 'edu', 'cert', 'fin', 'med', 'other')),
  name        text not null check (char_length(name) between 1 and 120),
  issue_date  date,
  expiry_date date,
  notes       text not null default '' check (char_length(notes) <= 1000),
  file_path   text not null,          -- where the file lives in the private bucket
  file_name   text,
  mime_type   text,
  size_bytes  integer,
  created_at  timestamptz not null default now()
);
create index if not exists documents_family_idx on public.documents (family_id);
create index if not exists documents_member_idx on public.documents (member_id);
create index if not exists documents_expiry_idx on public.documents (expiry_date) where expiry_date is not null;

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  stage       text not null check (stage in ('d90', 'd30', 'd7', 'expired')),
  message     text not null,
  created_at  timestamptz not null default now(),
  unique (document_id, stage)         -- this is what stops duplicate reminders
);
create index if not exists notifications_family_idx on public.notifications (family_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Security
-- All data tables are locked. Only the backend (service_role key) can read or write them,
-- and it checks that the caller owns the Family Space before every action.
-- ---------------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.families      enable row level security;
alter table public.members       enable row level security;
alter table public.documents     enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- 4. Private file storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;
-- No storage policies on purpose: nobody can open a file directly. The backend hands out 60-second signed links.
-- Give the backend service_role permission to access Harbor tables
GRANT USAGE ON SCHEMA public TO service_role;

GRANT ALL PRIVILEGES ON TABLE
  public.profiles,
  public.families,
  public.members,
  public.documents,
  public.notifications
TO service_role;
