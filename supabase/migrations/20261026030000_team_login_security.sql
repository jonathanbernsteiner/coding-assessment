-- Two-factor for team logins (lib/team/two-factor.ts, lib/team/storage/supabase-two-factor.ts) and
-- confirmed login email changes (lib/team/email-change.ts). Additive only: four new tables, nothing existing changes, so the code before this keeps running.
-- Like every table here, only the server reads or writes them, with the service role key: RLS on,
-- no policies, no grants for anon or authenticated. Secrets are sealed or hashed before they arrive.

-- One row per member who started or finished enrolment; no row means two-factor is off.
create table public.team_two_factor (
  member_id uuid primary key references public.team_members (id) on delete cascade,
  -- The TOTP key, AES-256-GCM sealed with SETTINGS_ENCRYPTION_KEY (lib/settings/secret-box.ts, "v1.iv.tag.data").
  secret_sealed text not null check (secret_sealed like 'v1.%'),
  -- Null while enrolment waits for the first code from the app.
  enabled_at timestamptz,
  -- The newest 30 second step a code was accepted for: one code never works twice.
  last_step bigint check (last_step is null or last_step >= 0),
  created_at timestamptz not null default now()
);

-- Recovery codes, as SHA-256 only. Using one is
--   update team_recovery_codes set used_at = now() where code_hash = $1 and member_id = $2 and used_at is null
create table public.team_recovery_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  member_id uuid not null references public.team_members (id) on delete cascade,
  used_at timestamptz
);
create index team_recovery_codes_member_idx on public.team_recovery_codes (member_id);

-- A login whose password matched and whose code is still to come (5 minutes). The cookie holds the token, this row its SHA-256.
create table public.team_login_challenges (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  member_id uuid not null references public.team_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index team_login_challenges_member_idx on public.team_login_challenges (member_id);
create index team_login_challenges_expires_idx on public.team_login_challenges (expires_at);

-- A login email change waiting for the new address to confirm it by link (lib/team/email-change.ts).
-- Only the newest one per member exists; using it is a delete ... returning, so it works once.
create table public.team_email_changes (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  member_id uuid not null references public.team_members (id) on delete cascade,
  new_email text not null check (new_email = lower(btrim(new_email)) and length(new_email) between 3 and 254),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index team_email_changes_member_idx on public.team_email_changes (member_id);

alter table public.team_two_factor enable row level security;
alter table public.team_recovery_codes enable row level security;
alter table public.team_login_challenges enable row level security;
alter table public.team_email_changes enable row level security;
revoke all on table public.team_two_factor, public.team_recovery_codes, public.team_login_challenges, public.team_email_changes from anon, authenticated;
grant select, insert, update, delete on table public.team_two_factor, public.team_recovery_codes, public.team_login_challenges, public.team_email_changes to service_role;

-- A safety net for tables added later: nothing created by this role in public is granted to the
-- public API keys by default any more (Supabase grants anon and authenticated everything on new
-- tables unless told otherwise). Each migration still enables RLS and revokes explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;
