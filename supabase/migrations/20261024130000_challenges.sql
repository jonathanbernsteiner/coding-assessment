-- Challenge settings (lib/challenges): one row per registered challenge id, seeded from
-- challenges/<id>/challenge.json on first read and edited under Challenges › Configurations.
-- The starter code stays in the repo and the workspace snapshot in the env; the id links them.
-- Only the server reads or writes rows, with the service role key: RLS on with no policies,
-- anon/authenticated get no grants, like the other tables. A change is one
--   update challenges set ... where id = $id and version = $expected
create table public.challenges (
  id text primary key check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and char_length(id) <= 40),
  title text not null check (char_length(title) between 1 and 80),
  role text not null check (char_length(role) between 1 and 80),
  time_limit_minutes integer not null check (time_limit_minutes between 1 and 40),
  deadline_days integer not null check (deadline_days between 1 and 60),
  read_seconds integer not null check (read_seconds between 5 and 60),
  readme text not null check (char_length(readme) >= 1),
  transcription_hint text not null check (char_length(transcription_hint) between 1 and 900),
  -- [{ "text": "...", "answerSeconds": 120 }, ...], 1 to 12 entries (lib/challenges/schema.ts checks each)
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 12),
  created_on date not null,
  updated_at timestamptz not null default now(),
  version integer not null check (version >= 1)
);

alter table public.challenges enable row level security;
revoke all on table public.challenges from anon, authenticated, service_role;
grant select, insert, update on table public.challenges to service_role;
