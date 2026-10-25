-- Display name: what a teammate's round avatar shows, "JB" for
-- Jordan Blake. Null until they choose one: the avatar then shows the initials of the name
-- (lib/team/display-name.ts). Additive only: older code never reads or writes it.
-- The organisation settings (company name, candidate contact, retention) need no change: they are
-- one more document, key 'organisation', in the settings table.

alter table public.team_members
  add column if not exists display_name text
  check (display_name is null or (length(btrim(display_name)) between 1 and 3 and display_name = btrim(display_name)));
