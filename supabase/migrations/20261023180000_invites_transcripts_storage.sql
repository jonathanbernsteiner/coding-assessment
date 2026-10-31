-- Hosted storage for the assessment app (lib/storage/supabase).
-- Only the server talks to these tables, with the service role key. RLS is on with no policies,
-- and anon/authenticated lose every grant, so the public API keys can read or write nothing.

-- One row per invite. `data` is the whole invite as lib/invite/schema.ts parses it; version and
-- status are derived from it so they can never drift. A save is
--   update invites set data = $next where token = $token and version = $expected
-- which Postgres runs atomically: of two concurrent boots or submits only one matches.
create table public.invites (
  token text primary key check (token ~ '^[0-9a-f]{64}$'),
  data jsonb not null,
  version integer generated always as ((data ->> 'version')::integer) stored,
  status text generated always as (data -> 'state' ->> 'status') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invites_data_token check (data ->> 'token' = token)
);
create index invites_status_idx on public.invites (status);

-- One transcript record per invite (lib/transcription/record.ts). Every write sets a new random
-- revision; a claim only lands while the revision it read is still current (compare and set),
-- and a run saves its outcome only while run_id still names it.
create table public.transcripts (
  token text primary key references public.invites (token) on delete cascade,
  data jsonb not null,
  run_id text generated always as (data ->> 'runId') stored,
  revision uuid not null,
  updated_at timestamptz not null default now(),
  constraint transcripts_data_token check (data ->> 'token' = token)
);

alter table public.invites enable row level security;
alter table public.transcripts enable row level security;
revoke all on table public.invites from anon, authenticated;
revoke all on table public.transcripts from anon, authenticated;
grant select, insert, update, delete on table public.invites to service_role;
grant select, insert, update, delete on table public.transcripts to service_role;

-- Submission files, recording chunks and answer clips. Private: no storage policies exist for it,
-- so only the service role reads it; reviewers get short-lived signed URLs. The app reads its name
-- from SUPABASE_BUCKET.
insert into storage.buckets (id, name, public)
values ('coding-assessment', 'coding-assessment', false)
on conflict (id) do nothing;
