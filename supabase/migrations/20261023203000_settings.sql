-- Company settings (lib/settings): one document per area, 'email' and 'notifications'.
-- Only the server reads or writes them, with the service role key. RLS is on with no policies and
-- anon/authenticated get no grants, like the other tables. The Slack webhook inside 'notifications'
-- is sealed with SETTINGS_ENCRYPTION_KEY (lib/settings/secret-box.ts), which never reaches the database.
create table public.settings (
  key text primary key check (key ~ '^[a-z][a-z_]{0,39}$'),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;
revoke all on table public.settings from anon, authenticated;
grant select, insert, update, delete on table public.settings to service_role;
