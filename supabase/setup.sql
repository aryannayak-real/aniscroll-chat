-- AniScroll Chat — one-shot Supabase setup
-- Generated from supabase/migrations/0001_init.sql + supabase/seed.sql.
-- Paste this whole file into the Supabase SQL editor and run it once.

-- AniScroll Chat — initial schema
--
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
-- It creates profiles, rooms, messages, Row Level Security policies, a basic
-- per-user rate limit, and enables Realtime for messages.
--
-- Security model:
--   * Every visitor signs in with Supabase anonymous auth, so auth.uid() is a
--     real (but account-free) identity.
--   * `profiles.visible_user_id` is the public AniScroll handle (AS-XXXX-...).
--     It is unique and permanent, but it is NOT a secret and never authorises
--     anything on its own.
--   * Clients may only write rows owned by auth.uid().

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  visible_user_id text not null unique,
  display_name text not null default 'Reader',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are readable by everyone" on public.profiles;
create policy "Profiles are readable by everyone"
  on public.profiles for select
  using (true);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- The public handle is claimed once and can never be changed. This prevents a
-- user from renaming themselves into somebody else's identity later.
create or replace function public.protect_visible_user_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.visible_user_id is distinct from old.visible_user_id then
    raise exception 'visible_user_id is permanent';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_protect_visible_user_id on public.profiles;
create trigger profiles_protect_visible_user_id
  before update on public.profiles
  for each row
  execute function public.protect_visible_user_id();

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------

create table if not exists public.rooms (
  id text primary key,
  name text not null,
  description text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.rooms enable row level security;

drop policy if exists "Rooms are readable by everyone" on public.rooms;
create policy "Rooms are readable by everyone"
  on public.rooms for select
  using (true);

-- Rooms are managed by the project owner (SQL editor / service role), never by
-- the browser client.

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists messages_room_created_idx
  on public.messages (room_id, created_at desc);

alter table public.messages enable row level security;

drop policy if exists "Messages are readable by everyone" on public.messages;
create policy "Messages are readable by everyone"
  on public.messages for select
  using (true);

drop policy if exists "Users can send messages as themselves" on public.messages;
create policy "Users can send messages as themselves"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.profiles p where p.id = auth.uid()
    )
  );

drop policy if exists "Users can delete their own messages" on public.messages;
create policy "Users can delete their own messages"
  on public.messages for delete
  to authenticated
  using (sender_id = auth.uid());

-- Messages are immutable: there is deliberately no UPDATE policy.

-- A lightweight flood guard. Full moderation (reports, blocks, CAPTCHA) comes
-- later; this only stops the most obvious spam loops.
create or replace function public.enforce_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent integer;
begin
  select count(*)
    into recent
    from public.messages
   where sender_id = new.sender_id
     and created_at > now() - interval '60 seconds';

  if recent >= 12 then
    raise exception 'rate limit: you are sending messages too quickly';
  end if;

  return new;
end;
$$;

drop trigger if exists messages_rate_limit on public.messages;
create trigger messages_rate_limit
  before insert on public.messages
  for each row
  execute function public.enforce_message_rate_limit();

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.rooms, public.messages to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, delete on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

-- Broadcast new messages and deletions to subscribed clients. RLS is still
-- enforced by Realtime.
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Default rooms (from seed.sql)
-- ---------------------------------------------------------------------------

-- AniScroll Chat — default rooms
--
-- Run after 0001_init.sql. Safe to run more than once.

insert into public.rooms (id, name, description, position)
values
  ('lounge', 'The Lounge', 'Say hello, talk about anything.', 0),
  ('anime', 'Anime', 'Seasonal picks, rewatches, and hot takes.', 1),
  ('manga', 'Manga & Novels', 'Panels, pages, and reading recommendations.', 2)
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      position = excluded.position;
