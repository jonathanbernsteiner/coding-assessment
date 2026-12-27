/** The hosted side of the operator scripts: the Supabase stores, cleanup of a test invite, and the sandboxes it started. */
import { Sandbox } from "@vercel/sandbox";
import { z } from "zod";
import { type ReviewerLogin, reviewerLogins } from "../e2e/reviewer-logins.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { createBucket } from "../lib/storage/supabase/bucket.ts";
import { createServiceClient, type SupabaseOptions, tableName } from "../lib/storage/supabase/client.ts";
import { createSupabaseStores } from "../lib/storage/supabase/stores.ts";
import type { Stores } from "../lib/storage/stores.ts";
import { ideKey } from "../lib/services/walkthrough-ide.ts";
import { activeIdeSandboxIds, stopWalkthroughIdes } from "../workspace/walkthrough-ide.ts";
import { workspaceStatus } from "../workspace/status.ts";
import { stopWorkspace } from "../workspace/stop.ts";

const STOPPED = "stopped";
const FILE_FOLDERS = ["submissions", "recordings", "media"] as const;

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is missing (.env.local or the shell)`);
  return value;
}

export const previewSecrets = () => ({
  bypass: required("VERCEL_AUTOMATION_BYPASS_SECRET"),
  cronSecret: required("CRON_SECRET"),
});

/** The QA bot first, then the shared password while it still works (e2e/reviewer-logins.ts). */
export const hostedReviewerLogins = (): readonly ReviewerLogin[] => reviewerLogins(process.env);

const supabase = (): SupabaseOptions => ({ url: required("SUPABASE_URL"), serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"), bucket: required("SUPABASE_BUCKET") });

/** The same tables and bucket the Preview deployment uses. */
export const hostedStores = (): Stores => createSupabaseStores(supabase());

export async function submittedInvite(token: string): Promise<Invite | null> {
  const invite = await hostedStores().invites.findByToken(token);
  return invite !== null && hasStatus(invite, "submitted") ? invite : null;
}

/** Deletes a test invite everywhere: its files in the bucket, then its row (the transcript row cascades). */
export async function removeTestInvite(token: string): Promise<void> {
  const options = supabase();
  const client = createServiceClient(options);
  const bucket = createBucket(client, options);
  await Promise.all(FILE_FOLDERS.map((folder) => bucket.removeAll(`${folder}/${token}/`)));
  const { error } = await client.from(tableName(options, "invites")).delete().eq("token", token);
  if (error !== null) throw new Error(`Delete test invite: ${error.message}`);
}

/** Every workspace sandbox seen ends stopped. Returns the final statuses. */
export async function stopSandboxes(sandboxIds: readonly string[]): Promise<readonly string[]> {
  return Promise.all(
    sandboxIds.map(async (sandboxId) => {
      if ((await workspaceStatus(sandboxId)) !== STOPPED) await stopWorkspace(sandboxId);
      return workspaceStatus(sandboxId);
    }),
  );
}

const listedSandboxes = z.array(z.object({ name: z.string(), status: z.string() }));
const ACTIVE = new Set(["pending", "running"]);

/** Names of this project's sandboxes still running (workspaces and media sandboxes alike). */
export async function runningSandboxes(): Promise<readonly string[]> {
  // toArray() yields the sandboxes themselves, whatever its type says; parse instead of trusting it.
  const listed = listedSandboxes.parse(await (await Sandbox.list()).toArray());
  return listed.filter((sandbox) => ACTIVE.has(sandbox.status)).map((sandbox) => sandbox.name);
}

/** Stops the walkthrough IDEs of the given invites (one left running by a record page a run closed). Returns their final statuses. */
export async function stopIdes(tokens: readonly string[]): Promise<readonly string[]> {
  return Promise.all(
    tokens.map(async (token) => {
      await stopWalkthroughIdes(ideKey(token));
      return (await activeIdeSandboxIds(ideKey(token))).length === 0 ? STOPPED : "running";
    }),
  );
}
