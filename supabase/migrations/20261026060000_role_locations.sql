alter table public.roles
  add column if not exists locations text[];

update public.roles set locations = array[location] where locations is null;

alter table public.roles drop constraint if exists roles_locations_check;
alter table public.roles
  add constraint roles_locations_check check (
    locations is null
    or (cardinality(locations) between 1 and 8 and array_position(locations, null) is null)
  );
