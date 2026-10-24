-- Challenges end to end: a challenge can be uploaded as a zip, gets its workspace
-- image built by the snapshot job (app/api/cron/snapshots) and can be archived. Rows from before
-- keep working: every new column has a default. An uploaded challenge starts with no questions
-- (the Configuration form asks for at least one), so the questions check allows an empty array.
alter table public.challenges
  -- The Vercel Sandbox snapshot the workspaces boot from; null until the job built it
  -- (the boot then falls back to WORKSPACE_SNAPSHOT_ID_<ID>, else installs everything).
  add column snapshot_id text check (snapshot_id is null or char_length(snapshot_id) >= 1),
  -- pending: queued for the job; building: a job holds it; ready: snapshot_id is set; failed: snapshot_error says why.
  add column snapshot_state text not null default 'pending' check (snapshot_state in ('pending', 'building', 'ready', 'failed')),
  -- When snapshot_state last changed (a build older than 20 minutes counts as stalled and is retried).
  add column snapshot_at timestamptz,
  add column snapshot_error text check (snapshot_error is null or char_length(snapshot_error) <= 500),
  -- The uploaded zip in the bucket: { "key": "starters/<id>/starter.zip", "bytes": 12345, "root": "folder/" }; null when the starter is in the repo.
  add column starter_archive jsonb check (starter_archive is null or jsonb_typeof(starter_archive) = 'object'),
  -- Set by Archive on the Challenges list; cleared by Unarchive. Archived challenges take no new invites.
  add column archived_at timestamptz;

alter table public.challenges drop constraint if exists challenges_questions_check;
alter table public.challenges
  add constraint challenges_questions_check check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 0 and 12);

-- The snapshot job and test cleanup delete a challenge record (never through the app's pages).
grant delete on table public.challenges to service_role;
