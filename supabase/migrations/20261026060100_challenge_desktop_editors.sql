-- Configurations › Desktop editors: false leaves an assessment's candidates the
-- browser VS Code only (no VS Code, Cursor or SSH connect). Additive: every row reads true, as
-- today, and older code never selects the column.
alter table public.challenges
  add column if not exists desktop_editors boolean not null default true;
