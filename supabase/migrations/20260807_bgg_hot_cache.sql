create table if not exists public.bgg_hot_games (
  position smallint primary key check (position between 1 and 20),
  bgg_id integer not null references public.games(bgg_id) on delete cascade,
  refreshed_at timestamptz not null default now()
);

alter table public.bgg_hot_games enable row level security;
