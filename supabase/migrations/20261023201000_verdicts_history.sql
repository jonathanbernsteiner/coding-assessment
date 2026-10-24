-- Reviewer verdicts and the candidate history (lib/verdicts, lib/history). Server only, like the
-- invites: RLS on with no policies, nothing granted to anon or authenticated.

-- One verdict per reviewer and submission. `data` is the whole verdict as lib/verdicts/schema.ts
-- parses it; version is derived from it, and a change is
--   update verdicts set data = $next where token = $token and reviewer_id = $me and version = $expected
create table public.verdicts (
  token text not null references public.invites (token) on delete cascade,
  reviewer_id text not null check (char_length(reviewer_id) between 1 and 200),
  data jsonb not null,
  version integer generated always as ((data ->> 'version')::integer) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (token, reviewer_id),
  constraint verdicts_data_token check (data ->> 'token' = token),
  constraint verdicts_data_reviewer check (data -> 'reviewer' ->> 'id' = reviewer_id),
  constraint verdicts_decision check (data ->> 'decision' in ('yes', 'no')),
  -- A No always says why; a Yes may.
  constraint verdicts_no_needs_note check (data ->> 'decision' = 'yes' or char_length(btrim(coalesce(data ->> 'note', ''))) > 0)
);

-- The candidate history, append only. `key` names the fact an event records (invited,
-- booted:<time>, ...): logging the same fact twice, live or by the backfill, stores it once
--   insert ... on conflict (token, key) do nothing
create table public.invite_events (
  id bigint generated always as identity primary key,
  token text not null references public.invites (token) on delete cascade,
  key text not null check (char_length(key) between 1 and 300),
  type text not null,
  at timestamptz not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  constraint invite_events_token_key unique (token, key),
  constraint invite_events_data check (data ->> 'token' = token and data ->> 'key' = key and data ->> 'type' = type)
);
create index invite_events_token_at_idx on public.invite_events (token, at, id);

-- Append only, for every role including the owner: a stored event never changes. (Deleting an
-- invite still removes its history through the foreign key; nothing else may delete.)
create function public.invite_events_refuse_update() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'invite_events is append only';
end;
$$;
create trigger invite_events_append_only
before update on public.invite_events
for each row execute function public.invite_events_refuse_update();

alter table public.verdicts enable row level security;
alter table public.invite_events enable row level security;
revoke all on table public.verdicts from anon, authenticated, service_role;
revoke all on table public.invite_events from anon, authenticated, service_role;
revoke all on sequence public.invite_events_id_seq from anon, authenticated;
revoke all on function public.invite_events_refuse_update() from public, anon, authenticated;
grant select, insert, update on table public.verdicts to service_role;
-- The server may read and add history, never change or delete it.
grant select, insert on table public.invite_events to service_role;
