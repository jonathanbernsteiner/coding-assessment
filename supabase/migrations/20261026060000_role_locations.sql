-- A role in more than one place. `locations` holds every pick; `location` keeps the first, so older code,
-- which reads and writes only `location`, keeps working. Additive: the column is nullable
-- (rows the old code inserts have none and read as [location]), and every row from before is backfilled.
alter table public.roles
  add column if not exists locations text[];

update public.roles set locations = array[location] where locations is null;

alter table public.roles drop constraint if exists roles_locations_check;
alter table public.roles
  add constraint roles_locations_check check (
    locations is null
    or (cardinality(locations) between 1 and 8 and array_position(locations, null) is null)
  );

-- Delete role: the app deletes a role only while no assessment names it and it is
-- not the last one (lib/roles/service.ts); the service role may now delete rows.
grant delete on table public.roles to service_role;
