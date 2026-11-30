create table if not exists public.watch_state (
  room_key text primary key references public.rooms(room_key) on delete cascade,
  source_url text not null,
  source_type text not null default 'direct'
    check (source_type in ('direct')),
  is_playing boolean not null default false,
  playback_time double precision not null default 0
    check (playback_time >= 0),
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.watch_state enable row level security;

drop policy if exists "Allow room watch state access"
on public.watch_state;

create policy "Allow room watch state access"
on public.watch_state
for all
to anon, authenticated
using (true)
with check (true);
