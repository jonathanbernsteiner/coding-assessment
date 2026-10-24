/**
 * End to end against a real Vercel Sandbox, through the same services the pages call:
 * invite -> boot (twice) -> write and commit NOTES.md in the sandbox -> submit.
 * Checks NOTES.md, git log and the tarball were stored and the sandbox is stopped.
 * Stops every sandbox it started, also on failure.
 *
 *   pnpm e2e        (needs VERCEL_OIDC_TOKEN in .env.local: `vercel env pull`)
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { timeLimitsWith } from "../lib/challenges/clocks.ts";
import { DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import { loadConfig } from "../lib/config.ts";
import { errorMessage } from "../lib/log.ts";
import { bootWorkspace, createInvite, type Deps, submitAssessment } from "../lib/services/index.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createSandboxGateway } from "../lib/workspace-gateway.ts";
import { workspaceStatus } from "../workspace/status.ts";
import { stopWorkspace } from "../workspace/stop.ts";
import { check, tarEntries, trackingGateway, writeAndCommitNotes } from "./e2e-checks.ts";

const NOTES = "# Notes\n\nE2E: written inside the sandbox by a shell command.\n";
const COMMIT_MESSAGE = "e2e notes";
const MS_PER_SECOND = 1_000;

async function timed<T>(label: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await work();
  console.log(`  ${label}: ${((performance.now() - start) / MS_PER_SECOND).toFixed(1)}s`);
  return result;
}

async function stored(deps: Deps, key: string | undefined): Promise<Buffer | null> {
  return key === undefined ? null : deps.artifacts.get(key);
}

async function runFlow(deps: Deps, created: () => readonly string[]): Promise<void> {
  const invite = await createInvite(deps, { name: "E2E Candidate", email: "e2e@example.com" });
  const booted = await timed("boot", () => bootWorkspace(deps, invite.token));
  if (booted.state.status !== "active" || booted.state.workspace === null) throw new Error("Boot did not activate");
  const { sandboxId } = booted.state.workspace;
  check(true, `booted ${sandboxId}`);

  const again = await bootWorkspace(deps, invite.token);
  check(created().length === 1 && JSON.stringify(again.state) === JSON.stringify(booted.state), "a second boot changes nothing");

  await timed("write + commit NOTES.md", () => writeAndCommitNotes(sandboxId, NOTES, COMMIT_MESSAGE));
  const submitted = await timed("submit", () => submitAssessment(deps, invite.token, "candidate"));
  if (submitted.state.status !== "submitted") throw new Error(`Submit ended in ${submitted.state.status}`);
  const { submission, collectionError } = submitted.state;
  check(collectionError === null && submission !== null, "submission stored without errors");

  check((await stored(deps, submission?.notes?.key))?.toString("utf8") === NOTES, "NOTES.md stored unchanged");
  const gitLog = (await stored(deps, submission?.gitLog.key))?.toString("utf8") ?? "";
  check(gitLog.includes(COMMIT_MESSAGE) && gitLog.includes("starter"), `git log stored: ${gitLog.trim().replace(/\n/g, " | ")}`);

  const entries = await tarEntries((await stored(deps, submission?.tarball.key)) ?? Buffer.alloc(0));
  check(entries.some((entry) => entry.endsWith("library-loans/NOTES.md")), `tarball holds NOTES.md (${entries.length} entries)`);
  check(entries.some((entry) => entry.endsWith("library-loans/.git/HEAD")), "tarball holds the git history");
  check(!entries.some((entry) => entry.includes("/.venv/")), "tarball leaves out .venv");

  check((await workspaceStatus(sandboxId)) === "stopped", "sandbox is stopped after submit");
}

async function stopAll(sandboxIds: readonly string[]): Promise<void> {
  const results = await Promise.allSettled(sandboxIds.map((id) => stopWorkspace(id)));
  results.forEach((result, index) => {
    if (result.status === "rejected") console.error(`  could not stop ${sandboxIds[index]}: ${errorMessage(result.reason)}`);
  });
  console.log(`  cleanup: stop requested for ${sandboxIds.length} sandbox(es)`);
}

async function main(): Promise<void> {
  const config = loadConfig();
  const dataDir = await mkdtemp(join(tmpdir(), "assessment-e2e-"));
  const tracked = trackingGateway(createSandboxGateway({ snapshotIds: config.snapshotIds }));
  const deps: Deps = {
    ...createLocalStores(dataDir),
    workspaces: tracked.gateway,
    now: () => new Date(),
    timeLimitMsOf: timeLimitsWith(config.clocks),
  };
  const snapshotId = config.snapshotIds[DEFAULT_CHALLENGE_ID];
  console.log(`E2E (${snapshotId === undefined ? "fresh sandbox" : `snapshot ${snapshotId}`})`);
  try {
    await runFlow(deps, tracked.created);
    console.log("\nE2E passed.");
  } finally {
    await stopAll(tracked.created());
    await rm(dataDir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(`\nE2E failed: ${errorMessage(error)}`);
  process.exitCode = 1;
});
