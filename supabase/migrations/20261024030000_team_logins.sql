-- Team logins (lib/team, lib/team/storage/supabase.ts): members with a role, their logins, the
-- one-time links to set a password, and failed logins for the rate limit. Like the other tables,
-- only the server reads or writes them, with the service role key: RLS on, no policies, and no
-- grants for anon or authenticated. Tokens and rate limit keys are stored as SHA-256 only.

create table public.team_members (
  id uuid primary key,
  email text not null unique check (email = lower(btrim(email)) and length(email) between 3 and 254),
  name text not null check (length(btrim(name)) between 1 and 100),
  role text not null check (role in ('owner', 'reviewer')),
  -- scrypt$N$r$p$salt$key (lib/team/password.ts); null until the setup link is used.
  password_hash text check (password_hash is null or password_hash like 'scrypt$%'),
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

-- A login: the browser's cookie holds the token, this row its SHA-256.
create table public.team_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  member_id uuid not null references public.team_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index team_sessions_member_idx on public.team_sessions (member_id);
create index team_sessions_expires_idx on public.team_sessions (expires_at);

-- A setup or reset link, valid until expires_at and only until used_at is set. Using one is
--   update team_links set used_at = now() where token_hash = $1 and used_at is null and expires_at > now()
-- so of two concurrent uses only one matches.
create table public.team_links (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  member_id uuid not null references public.team_members (id) on delete cascade,
  purpose text not null check (purpose in ('setup', 'reset')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index team_links_member_idx on public.team_links (member_id);

-- One row per failed login, per key (an email or a client address, hashed).
create table public.team_login_failures (
  id bigint generated always as identity primary key,
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  failed_at timestamptz not null default now()
);
create index team_login_failures_key_idx on public.team_login_failures (key_hash, failed_at);
create index team_login_failures_time_idx on public.team_login_failures (failed_at);

alter table public.team_members enable row level security;
alter table public.team_sessions enable row level security;
alter table public.team_links enable row level security;
alter table public.team_login_failures enable row level security;
revoke all on table public.team_members, public.team_sessions, public.team_links, public.team_login_failures from anon, authenticated;
grant select, insert, update, delete on table public.team_members, public.team_sessions, public.team_links, public.team_login_failures to service_role;
