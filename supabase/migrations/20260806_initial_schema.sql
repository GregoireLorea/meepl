create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  bgg_id integer not null unique,
  name text not null,
  year_published integer,
  thumbnail_url text,
  image_url text,
  min_players integer,
  max_players integer,
  playing_time integer,
  average_rating numeric(3,2),
  bgg_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.bgg_hot_games (
  position smallint primary key check (position between 1 and 20),
  bgg_id integer not null references public.games(bgg_id) on delete cascade,
  refreshed_at timestamptz not null default now()
);

create table public.collections (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  status text not null check (status in ('owned', 'wishlist', 'played', 'loaned')),
  personal_rating numeric(3,1) check (personal_rating between 0 and 10),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  rating numeric(3,1) not null check (rating between 0 and 10),
  body text not null check (char_length(body) between 10 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, game_id)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id),
  group_id uuid references public.groups(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  played_at timestamptz not null default now(),
  location text,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);

create table public.session_players (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  score integer,
  rank integer check (rank > 0),
  primary key (session_id, user_id)
);

alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.bgg_hot_games enable row level security;
alter table public.collections enable row level security;
alter table public.reviews enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.sessions enable row level security;
alter table public.session_players enable row level security;

create function public.is_group_member(target_group_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = target_group_id and user_id = auth.uid());
$$;

create function public.add_group_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create policy "profiles are visible to signed-in users" on public.profiles for select to authenticated using (true);
create policy "users update their profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "catalog is readable" on public.games for select to authenticated using (true);
create policy "users manage their collection" on public.collections for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reviews are visible to signed-in users" on public.reviews for select to authenticated using (true);
create policy "users create reviews" on public.reviews for insert to authenticated with check (user_id = auth.uid());
create policy "users update their reviews" on public.reviews for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "users delete their reviews" on public.reviews for delete to authenticated using (user_id = auth.uid());
create policy "members can read groups" on public.groups for select to authenticated using (public.is_group_member(id));
create policy "users create groups" on public.groups for insert to authenticated with check (owner_id = auth.uid());
create policy "owners update their groups" on public.groups for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owners delete their groups" on public.groups for delete to authenticated using (owner_id = auth.uid());
create policy "members can read group membership" on public.group_members for select to authenticated using (public.is_group_member(group_id));
create policy "owners manage group membership" on public.group_members for all to authenticated using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid())) with check (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = auth.uid()));
create policy "members can read sessions" on public.sessions for select to authenticated using (group_id is null or public.is_group_member(group_id));
create policy "users create sessions" on public.sessions for insert to authenticated with check (created_by = auth.uid() and (group_id is null or public.is_group_member(group_id)));
create policy "session creators update sessions" on public.sessions for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy "session creators delete sessions" on public.sessions for delete to authenticated using (created_by = auth.uid());
create policy "players can read session scores" on public.session_players for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and (s.group_id is null or public.is_group_member(s.group_id))));
create policy "session creators manage scores" on public.session_players for all to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.created_by = auth.uid())) with check (exists (select 1 from public.sessions s where s.id = session_id and s.created_by = auth.uid()));

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
create trigger on_group_created after insert on public.groups for each row execute procedure public.add_group_owner();
