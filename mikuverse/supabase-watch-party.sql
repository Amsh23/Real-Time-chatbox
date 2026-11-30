-- MikuVerse shared watch-party state migration.
-- Run once in Supabase SQL Editor after the original supabase-schema.sql.
create table if not exists public.watch_state (
  room_key text primary key references public.rooms(room_key) on delete cascade,
  source_url text not null,
  source_type text not null default 'direct' check (source_type in ('direct')),
  is_playing boolean not null default false,
  current_time double precision not null default 0 check (current_time >= 0),
  updated_by text not null,
  updated_at timestamptz not null default now()
);
alter table public.watch_state enable row level security;
drop policy if exists "MikuVerse watch state readable" on public.watch_state;
create policy "MikuVerse watch state readable" on public.watch_state
  for select to anon, authenticated using (true);
drop policy if exists "MikuVerse watch state writable" on public.watch_state;
create policy "MikuVerse watch state writable" on public.watch_state
  for all to anon, authenticated
  using (true)
  with check (
    char_length(room_key) between 1 and 80
    and char_length(source_url) between 1 and 2000
    and source_url ~ '^https?://'
    and char_length(updated_by) between 1 and 24
    and current_time >= 0
  );
