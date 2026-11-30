-- MikuVerse v2 migration. Run once in Supabase SQL Editor.
-- Adds room ownership and shared playlist metadata.
alter table public.rooms add column if not exists host_id text;
alter table public.rooms add column if not exists playlist jsonb not null default '[]'::jsonb;
alter table public.rooms alter column playlist set default '[]'::jsonb;

-- Existing rooms can be claimed by the first device that joins them.
drop policy if exists "MikuVerse rooms update" on public.rooms;
create policy "MikuVerse rooms update" on public.rooms
for update to anon, authenticated using (true) with check (true);

-- Ensure the watch-state table and realtime publication exist.
create table if not exists public.watch_state (
  room_key text primary key references public.rooms(room_key) on delete cascade,
  source_url text not null,
  source_type text not null default 'direct' check (source_type = 'direct'),
  is_playing boolean not null default false,
  playback_time double precision not null default 0 check (playback_time >= 0),
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.watch_state enable row level security;
drop policy if exists "Allow room watch state access" on public.watch_state;
create policy "Allow room watch state access" on public.watch_state
for all to anon, authenticated using (true) with check (true);

do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.rooms;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- IMPORTANT: This is an anonymous demo configuration, not secure against deliberate tampering.
-- For a public production service, enable Supabase Auth and enforce host ownership in RLS/RPC.
