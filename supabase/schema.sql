-- Run once in Supabase: SQL Editor -> New query -> paste -> Run
create extension if not exists postgis;

create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  emoji text not null default '🙂',
  bio text not null default '' check (char_length(bio) <= 80),
  sim1 text, sim2 text, custom text,
  pick text not null default 'sim1' check (pick in ('sim1','sim2','custom')),
  channel text not null default 'wa' check (channel in ('wa','call')),
  share_code text unique not null default substr(md5(random()::text || clock_timestamp()::text), 1, 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists presence (
  user_id uuid primary key references profiles(user_id) on delete cascade,
  geog geography(point, 4326),
  visible boolean not null default false,
  vibe text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists presence_geog_idx on presence using gist (geog);

create table if not exists connections (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references profiles(user_id) on delete cascade,
  target uuid not null references profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  requester_number text, requester_channel text,
  target_number text, target_channel text,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (requester <> target)
);
create index if not exists connections_requester_idx on connections (requester);
create index if not exists connections_target_idx on connections (target);

create table if not exists blocks (
  blocker uuid references profiles(user_id) on delete cascade,
  blocked uuid references profiles(user_id) on delete cascade,
  primary key (blocker, blocked)
);

-- The API talks to Postgres directly with a server-side role.
-- RLS on + no policies = the public Supabase REST API can never read these tables.
alter table profiles enable row level security;
alter table presence enable row level security;
alter table connections enable row level security;
alter table blocks enable row level security;
