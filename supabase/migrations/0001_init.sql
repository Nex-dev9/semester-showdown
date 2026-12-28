-- Semester Showdown schema.
-- The app writes through its own server. Signed-in users only ever get SELECT, limited by the
-- policies below, so a friend can't read private data even by calling Supabase directly.

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  invite_code text not null unique,
  season_start date not null default '2027-01-04',
  season_end date not null default '2027-04-30',
  daily_steps int not null default 10000 check (daily_steps between 1000 and 50000),
  created_at timestamptz not null default now()
);

-- Visible to everyone in the same group.
create table public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 30),
  is_owner boolean not null default false,
  goal_type text check (goal_type in ('weight','strength')),
  weekly_workouts int not null default 4 check (weekly_workouts between 1 and 7),
  show_weight boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.players(group_id);

-- Visible only to the player.
create table public.player_private (
  player_id uuid primary key references public.players(id) on delete cascade,
  target_pct double precision,
  height_cm double precision,
  unit text not null default 'lb' check (unit in ('lb','kg'))
);
create table public.lifts (
  player_id uuid not null references public.players(id) on delete cascade,
  name text not null,
  template_id text,
  position int not null default 0,
  primary key (player_id, name)
);
create table public.weigh_ins (
  player_id uuid not null references public.players(id) on delete cascade,
  date date not null,
  kg double precision not null check (kg between 25 and 400),
  source text not null default 'manual' check (source in ('manual','shortcut','hevy')),
  primary key (player_id, date)
);
create table public.steps (
  player_id uuid not null references public.players(id) on delete cascade,
  date date not null,
  count int not null check (count between 0 and 150000),
  source text not null default 'manual' check (source in ('manual','shortcut')),
  primary key (player_id, date)
);
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  source text not null check (source in ('manual','hevy')),
  external_id text,
  title text not null,
  date date not null,
  minutes int,
  exercises jsonb not null default '[]',
  unique (player_id, external_id)
);
create index on public.workouts(player_id, date);
create table public.passes (
  player_id uuid not null references public.players(id) on delete cascade,
  week int not null check (week between 1 and 60),
  primary key (player_id, week)
);
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  date date not null,
  pose text not null check (pose in ('front','side','back')),
  path text not null unique,
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.photos(player_id, date);

-- Server only: no policy and no grant, so signed-in users can never read these.
create table public.health_keys (
  player_id uuid primary key references public.players(id) on delete cascade,
  key_hash text not null unique,
  last_used_at timestamptz
);
create table public.hevy_connections (
  player_id uuid primary key references public.players(id) on delete cascade,
  hevy_user_id text not null unique,
  username text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  synced_at timestamptz,
  needs_reconnect boolean not null default false
);

create function public.my_group() returns uuid
  language sql stable security definer set search_path = ''
  as $$ select group_id from public.players where id = auth.uid() $$;
create function public.shares_weight(p uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.players where id = p and show_weight and group_id = public.my_group()) $$;
create function public.in_my_group(p uuid) returns boolean
  language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.players where id = p and group_id = public.my_group()) $$;

alter table public.groups enable row level security;
alter table public.players enable row level security;
alter table public.player_private enable row level security;
alter table public.lifts enable row level security;
alter table public.weigh_ins enable row level security;
alter table public.steps enable row level security;
alter table public.workouts enable row level security;
alter table public.passes enable row level security;
alter table public.photos enable row level security;
alter table public.health_keys enable row level security;
alter table public.hevy_connections enable row level security;

create policy read_own_group on public.groups for select to authenticated using (id = public.my_group());
create policy read_group_players on public.players for select to authenticated using (group_id = public.my_group());
create policy read_own on public.player_private for select to authenticated using (player_id = auth.uid());
create policy read_own on public.lifts for select to authenticated using (player_id = auth.uid());
create policy read_own on public.steps for select to authenticated using (player_id = auth.uid());
create policy read_own on public.workouts for select to authenticated using (player_id = auth.uid());
create policy read_own on public.passes for select to authenticated using (player_id = auth.uid());
create policy read_own_or_shared on public.weigh_ins for select to authenticated
  using (player_id = auth.uid() or public.shares_weight(player_id));
create policy read_own_or_shared on public.photos for select to authenticated
  using (player_id = auth.uid() or (shared and public.in_my_group(player_id)));

revoke all on all tables in schema public from anon, authenticated;
grant select on public.groups, public.players, public.player_private, public.lifts, public.steps,
  public.workouts, public.passes, public.weigh_ins, public.photos to authenticated;
revoke execute on function public.my_group(), public.shares_weight(uuid), public.in_my_group(uuid) from public, anon;
grant execute on function public.my_group(), public.shares_weight(uuid), public.in_my_group(uuid) to authenticated;
