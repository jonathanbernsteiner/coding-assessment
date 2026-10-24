-- The team's decision per submission (lib/decisions): Pending, Advance or Reject. It changes no
-- invite status and sends nothing. Server only, like the verdicts:
-- RLS on with no policies, nothing granted to anon or authenticated.

-- At most one row per invite; no row means Pending. `data` is the whole record as
-- lib/decisions/schema.ts parses it; version is derived from it, and a change is
--   update decisions set data = $next where token = $token and version = $expected
create table public.decisions (
  token text primary key references public.invites (token) on delete cascade,
  data jsonb not null,
  version integer generated always as ((data ->> 'version')::integer) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint decisions_data_token check (data ->> 'token' = token),
  constraint decisions_decision check (data ->> 'decision' in ('pending', 'advance', 'reject')),
  constraint decisions_decided_by check (char_length(data -> 'decidedBy' ->> 'id') between 1 and 200)
);

alter table public.decisions enable row level security;
revoke all on table public.decisions from anon, authenticated, service_role;
-- The server may read, add and change a decision, never delete one (a removed invite takes it along).
grant select, insert, update on table public.decisions to service_role;
