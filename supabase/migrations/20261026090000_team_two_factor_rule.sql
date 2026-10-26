-- Two-factor for everyone (lib/team/two-factor-rule.ts) and login codes by email as its backup
-- (lib/team/email-codes.ts), and the inactivity timeout of a login. Additive only: two columns and one new table, so the code
-- before this keeps running. Apply after 20261026030000_team_login_security.sql.
-- The rule itself ("Require two-factor for everyone") is the settings document 'security'; no table.

-- A machine account (the QA bot of automated runs) cannot type codes: exempt from the rule. Set only
-- by `pnpm team:qa-bot`, never by the app and never by an email pattern.
alter table public.team_members add column is_machine boolean not null default false;

-- The last request of a login, written every few minutes, for the one hour inactivity timeout
-- (NIST SP 800-63B-4 2.2.3). Older rows have none; their start counts.
alter table public.team_sessions add column last_seen_at timestamptz;

-- The newest login code emailed to a member, as SHA-256; it works 10 minutes and once (using it removes the row).
create table public.team_email_codes (
  member_id uuid primary key references public.team_members (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.team_email_codes enable row level security;
revoke all on table public.team_email_codes from anon, authenticated;
grant select, insert, update, delete on table public.team_email_codes to service_role;

-- The default privileges of 20261026030000 cover objects made after it; these cover the ones that
-- already exist (security review, finding 14): no sequence or function in public is the public keys'.
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;
