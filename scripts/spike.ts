/**
 * Spike: can a candidate workspace run in a Vercel Sandbox with VS Code in the browser?
 * Runs the whole path twice, from scratch and from a prepared snapshot, and stops every sandbox.
 *
 *   pnpm spike        (needs VERCEL_OIDC_TOKEN in .env.local: `vercel env pull`)
 */
import { Snapshot } from "@vercel/sandbox";
import { challengeOf, DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import { createWorkspace, type Workspace } from "../workspace/create.ts";
import { prepareSnapshot } from "../workspace/prepare-snapshot.ts";
import { errorMessage } from "../workspace/run-script.ts";
import { stopWorkspace } from "../workspace/stop.ts";
import {
  checkEditorPage,
  checkNotesRoundTrip,
  checkTokenRequired,
  checkWebSocket,
  describeRepo,
} from "./spike-checks.ts";

const MS_PER_SECOND = 1_000;

function seconds(fromMs: number): string {
  return `${((performance.now() - fromMs) / MS_PER_SECOND).toFixed(1)}s`;
}

async function timed<T>(label: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await work();
  console.log(`  ${label}: ${seconds(start)}`);
  return result;
}

async function verify(workspace: Workspace): Promise<void> {
  console.log(`  sandbox: ${workspace.sandboxId} at ${new URL(workspace.url).host}`);
  await timed("editor page (HTTP 200, VS Code HTML)", () => checkEditorPage(workspace.url));
  await timed("no token refused (HTTP 403)", () => checkTokenRequired(workspace.url));
  await timed("WebSocket upgrade", () => checkWebSocket(workspace.url));
  const report = await describeRepo(workspace.sandboxId);
  console.log(report.trimEnd().replace(/^/gm, "    "));
  await timed("NOTES.md write + read back", () => checkNotesRoundTrip(workspace.sandboxId));
}

async function runCase(label: string, create: () => Promise<Workspace>): Promise<void> {
  console.log(`\n${label}`);
  const workspace = await timed("create end to end", create);
  try {
    await verify(workspace);
  } finally {
    await timed("stop", () => stopWorkspace(workspace.sandboxId));
  }
}

async function deleteSnapshot(snapshotId: string): Promise<void> {
  const snapshot = await Snapshot.get({ snapshotId });
  await snapshot.delete();
  console.log(`  snapshot ${snapshotId} deleted`);
}

async function main(): Promise<void> {
  const challenge = challengeOf(DEFAULT_CHALLENGE_ID);
  await runCase("Fresh: image + install everything", () => createWorkspace({ challenge }));

  console.log("\nPrepare snapshot (one time per challenge version)");
  const snapshotId = await timed("prepare snapshot", () => prepareSnapshot(challenge));
  try {
    await runCase("From snapshot", () => createWorkspace({ challenge, snapshotId }));
  } finally {
    await deleteSnapshot(snapshotId);
  }
  console.log("\nSpike passed.");
}

main().catch((error: unknown) => {
  console.error(`\nSpike failed: ${errorMessage(error)}`);
  process.exitCode = 1;
});
