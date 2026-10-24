-- Roles (lib/roles): one row per role, seeded from challenges/roles.json the first time the empty
-- table is read, then added to by New role and edited on the role's Settings tab. A challenge
-- belongs to the role whose title its `role` names; is_open false (Mark as filled) blocks new
-- invites until Reopen role. Only the server reads or writes rows, with the service role key:
-- RLS on with no policies, anon/authenticated get no grants, like the other tables. A change is one
--   update roles set ... where id = $id and version = $expected
create table public.roles (
  id text primary key check (id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and char_length(id) <= 60),
  title text not null check (char_length(title) between 1 and 80),
  team text not null check (char_length(team) between 1 and 80),
  location text not null check (char_length(location) between 1 and 80),
  employment_type text not null check (employment_type in ('full_time', 'part_time', 'intern', 'contract')),
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null check (version >= 1)
);

-- Two roles with one title could not be told apart from a challenge (lib/roles/service.ts checks it first).
create unique index roles_title_key on public.roles (lower(title));

alter table public.roles enable row level security;
revoke all on table public.roles from anon, authenticated, service_role;
grant select, insert, update on table public.roles to service_role;
