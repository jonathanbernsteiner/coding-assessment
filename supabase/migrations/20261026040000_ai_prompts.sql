-- The AI conversations of a submission (lib/ai-prompts): one row per invite, `data` the whole
-- AiPromptsRecord as lib/ai-prompts/schema.ts parses it. Written once at submit (a second submit
-- of the same invite replaces it), read by the review page's AI chats tab. Server only, like the
-- invites: RLS on with no policies, nothing granted to anon or authenticated.
create table public.ai_prompts (
  token text primary key references public.invites (token) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_prompts_data_token check (data ->> 'token' = token),
  constraint ai_prompts_data_version check ((data ->> 'version')::integer = 1)
);

alter table public.ai_prompts enable row level security;
revoke all on table public.ai_prompts from anon, authenticated;
grant select, insert, update, delete on table public.ai_prompts to service_role;
