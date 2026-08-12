create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  scheduled_for timestamptz not null,
  location text check (char_length(location) <= 120),
  message text check (char_length(message) <= 500),
  status text not null default 'planned' check (status in ('planned', 'accepted', 'declined', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.challenge_players (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  title text check (char_length(title) <= 80),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.friendships enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_players enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

create or replace function public.is_friend_with(target_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and (
        (requester_id = auth.uid() and addressee_id = target_user_id)
        or (requester_id = target_user_id and addressee_id = auth.uid())
      )
  );
$$;

create or replace function public.is_conversation_member(target_conversation_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = target_conversation_id and user_id = auth.uid()
  );
$$;

create policy "users read their friendships" on public.friendships
for select to authenticated
using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "users request friendships" on public.friendships
for insert to authenticated
with check (requester_id = auth.uid());

create policy "users answer friendships" on public.friendships
for update to authenticated
using (requester_id = auth.uid() or addressee_id = auth.uid())
with check (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "challenge participants can read challenges" on public.challenges
for select to authenticated
using (
  created_by = auth.uid()
  or exists (select 1 from public.challenge_players cp where cp.challenge_id = id and cp.user_id = auth.uid())
);

create policy "users create challenges" on public.challenges
for insert to authenticated
with check (created_by = auth.uid());

create policy "challenge creators update challenges" on public.challenges
for update to authenticated
using (created_by = auth.uid())
with check (created_by = auth.uid());

create policy "challenge participants can read players" on public.challenge_players
for select to authenticated
using (
  user_id = auth.uid()
  or exists (select 1 from public.challenges c where c.id = challenge_id and c.created_by = auth.uid())
);

create policy "challenge creators add players" on public.challenge_players
for insert to authenticated
with check (exists (select 1 from public.challenges c where c.id = challenge_id and c.created_by = auth.uid()));

create policy "players answer challenges" on public.challenge_players
for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "members read conversations" on public.conversations
for select to authenticated
using (public.is_conversation_member(id));

create policy "users create conversations" on public.conversations
for insert to authenticated
with check (created_by = auth.uid());

create policy "members read conversation members" on public.conversation_members
for select to authenticated
using (public.is_conversation_member(conversation_id));

create policy "conversation creators add members" on public.conversation_members
for insert to authenticated
with check (
  user_id = auth.uid()
  or exists (select 1 from public.conversations c where c.id = conversation_id and c.created_by = auth.uid())
);

create policy "members read messages" on public.messages
for select to authenticated
using (public.is_conversation_member(conversation_id));

create policy "members send messages" on public.messages
for insert to authenticated
with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
