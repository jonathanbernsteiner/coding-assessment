/**
 * Gives one test run its own copies of the tables (same columns, generated columns, checks and
 * keys as the migration, RLS on, no anon grants) under a random prefix, and its own private
 * bucket. Both are removed again when the run ends, whatever happened.
 */
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import type { TestProject } from "vitest/node";
import { TEAM_TABLES } from "../../lib/team/storage/supabase.ts";
import { supabaseCredentials, withDatabase } from "./database.ts";

/** Referenced tables first: they are created in this order and dropped in the reverse one. */
const TABLES = ["invites", "transcripts", "verdicts", "decisions", "invite_events", ...TEAM_TABLES, "settings", "ai_prompts"] as const;
/** What the service role may do on a copy where the migrations allow less than all four: the history is append only. */
const LIMITED_GRANTS: Readonly<Record<string, string>> = { verdicts: "select, insert, update", decisions: "select, insert, update", invite_events: "select, insert" };
const FULL_GRANTS = "select, insert, update, delete";
/** `like ... including all` copies no foreign keys; these get theirs back, with the cascade. */
const MEMBER_TABLES = ["team_sessions", "team_links", "team_two_factor", "team_recovery_codes", "team_login_challenges", "team_email_changes", "team_email_codes"] as const;
const SCHEMA_POLL_MS = 500;
const SCHEMA_WAIT_MS = 30_000;
/** Emptying a bucket finishes in the background; deleting it can fail until it has. */
const DELETE_BUCKET_ATTEMPTS = 10;

export interface SupabaseTestTarget {
  readonly tablePrefix: string;
  readonly bucket: string;
}

declare module "vitest" {
  export interface ProvidedContext {
    supabaseTest: SupabaseTestTarget;
  }
}

const serviceStorage = () => {
  const { url, serviceRoleKey } = supabaseCredentials();
  return createClient(url, serviceRoleKey, { auth: { persistSession: false } });
};

const copyTable = (prefix: string, table: string) => `
  create table public.${prefix}${table} (like public.${table} including all);
  alter table public.${prefix}${table} enable row level security;
  revoke all on table public.${prefix}${table} from anon, authenticated, service_role;
  grant ${LIMITED_GRANTS[table] ?? FULL_GRANTS} on table public.${prefix}${table} to service_role;`;

const memberKey = (prefix: string, table: string) => `
  alter table public.${prefix}${table} add foreign key (member_id) references public.${prefix}team_members (id) on delete cascade;`;

/** PostgREST learns about new tables from a schema reload; wait until it serves them. */
async function waitForApi(prefix: string, startedAt: number = Date.now()): Promise<void> {
  const client = serviceStorage();
  const results = await Promise.all(TABLES.map((table) => client.from(`${prefix}${table}`).select("*").limit(1)));
  if (results.every((result) => result.error === null)) return;
  if (Date.now() - startedAt > SCHEMA_WAIT_MS) throw new Error(`The API never served the ${prefix} tables`);
  await sleep(SCHEMA_POLL_MS);
  return waitForApi(prefix, startedAt);
}

export async function deleteTestBucket(bucket: string, attempt: number = 1): Promise<void> {
  const { storage } = serviceStorage();
  const emptied = await storage.emptyBucket(bucket);
  if (emptied.error !== null) throw new Error(`Could not empty test bucket ${bucket}: ${emptied.error.message}`);
  const deleted = await storage.deleteBucket(bucket);
  if (deleted.error === null) return;
  if (attempt >= DELETE_BUCKET_ATTEMPTS) throw new Error(`Could not delete test bucket ${bucket}: ${deleted.error.message}`);
  await sleep(SCHEMA_POLL_MS * attempt);
  return deleteTestBucket(bucket, attempt + 1);
}

/** Removes only what setup() made for this run: the prefixed tables and the run's bucket. */
async function removeRunData(target: SupabaseTestTarget): Promise<void> {
  const statements = [...TABLES].reverse().map((table) => `drop table if exists public.${target.tablePrefix}${table};`);
  try {
    await deleteTestBucket(target.bucket);
  } finally {
    await withDatabase((sql) => sql.unsafe(statements.join("\n")));
  }
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const run = randomBytes(4).toString("hex");
  const target = { tablePrefix: `test_${run}_`, bucket: `coding-assessment-test-${run}` };
  const create = [...TABLES.map((table) => copyTable(target.tablePrefix, table)), ...MEMBER_TABLES.map((table) => memberKey(target.tablePrefix, table))].join("\n");
  await withDatabase((sql) => sql.unsafe(`${create}\nnotify pgrst, 'reload schema';`));
  const { error } = await serviceStorage().storage.createBucket(target.bucket, { public: false });
  if (error !== null) {
    await removeRunData(target);
    throw new Error(`Could not create the test bucket: ${error.message}`);
  }
  await waitForApi(target.tablePrefix);
  project.provide("supabaseTest", target);
  return () => removeRunData(target);
}
