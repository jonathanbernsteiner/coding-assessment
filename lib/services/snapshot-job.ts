/**
 * The snapshot job: builds the workspace image of the next challenge whose snapshot_state is
 * pending (app/api/cron/snapshots, every 15 minutes hosted). The row is claimed as "building"
 * first, so two overlapping runs never build the same image; a claim older than BUILD_STALLED_MS
 * (a run that died) is taken again. Ready stores the snapshot id, failed the error for the chip.
 */
import type { ChallengeCatalog } from "../challenges/store.ts";
import { type Challenge, isArchived } from "../challenges/schema.ts";
import type { StarterSource } from "../challenges/starter-source.ts";
import { errorMessage, logError } from "../log.ts";
import type { SnapshotGateway } from "./snapshot-gateway.ts";

const MINUTE_MS = 60_000;
/** A build holds its claim this long; prepareSnapshot gives up after 15 minutes. */
export const BUILD_STALLED_MS = 20 * MINUTE_MS;
const MAX_ERROR_LENGTH = 500;
/** A save that loses the race to a Configuration save is tried again this often. */
const SAVE_ATTEMPTS = 3;

export interface SnapshotJobDeps {
  readonly challenges: ChallengeCatalog;
  readonly snapshots: SnapshotGateway;
  readonly starter: StarterSource;
  readonly now: () => Date;
}

export interface SnapshotJobResult {
  /** Challenges looked at. */
  readonly checked: number;
  /** The challenge built this run, null when nothing was pending. */
  readonly built: string | null;
  readonly failed: string | null;
}

type SnapshotFields = Pick<Challenge, "snapshotId" | "snapshotState" | "snapshotAt" | "snapshotError">;

/** Pending, or building since longer than a build can take (the run that claimed it died). */
export function isDue(challenge: Challenge, now: Date): boolean {
  if (isArchived(challenge)) return false;
  if (challenge.snapshotState === "pending") return true;
  if (challenge.snapshotState !== "building") return false;
  return challenge.snapshotAt === null || now.getTime() - Date.parse(challenge.snapshotAt) >= BUILD_STALLED_MS;
}

/** Writes the snapshot fields onto the current record, re-reading when a Configuration save got in between. */
async function writeSnapshot(deps: SnapshotJobDeps, id: string, fields: SnapshotFields, attempt: number = 1): Promise<Challenge> {
  const current = await deps.challenges.get(id);
  const next: Challenge = { ...current, ...fields, version: current.version + 1, updatedAt: deps.now().toISOString() };
  if (await deps.challenges.save(next, current.version)) return next;
  if (attempt >= SAVE_ATTEMPTS) throw new Error(`Challenge ${id} kept changing while the snapshot state was saved`);
  return writeSnapshot(deps, id, fields, attempt + 1);
}

/** Claims the challenge: only the run whose compare-and-set lands builds it. Null when another run was first. */
async function claim(deps: SnapshotJobDeps, challenge: Challenge): Promise<Challenge | null> {
  const next: Challenge = { ...challenge, snapshotState: "building", snapshotAt: deps.now().toISOString(), snapshotError: null, version: challenge.version + 1, updatedAt: deps.now().toISOString() };
  return (await deps.challenges.save(next, challenge.version)) ? next : null;
}

/** The step and the last line the failing command printed ("Install Python 3.12 environment: exited with code 2 (error: No `project.version`…)"), within the column's length. */
export function summarizeBuildError(error: unknown): string {
  const lines = errorMessage(error).split("\n").map((line) => line.trim()).filter((line) => line !== "");
  const first = lines[0] ?? "The build failed.";
  const last = lines.length > 1 ? lines[lines.length - 1] : null;
  return (last === null ? first : `${first} (${last})`).slice(0, MAX_ERROR_LENGTH);
}

/** Builds one challenge's image and records the outcome. */
export async function buildSnapshot(deps: SnapshotJobDeps, challenge: Challenge): Promise<Challenge> {
  try {
    const snapshotId = await deps.snapshots.build(challenge, deps.starter);
    return await writeSnapshot(deps, challenge.id, { snapshotId, snapshotState: "ready", snapshotAt: deps.now().toISOString(), snapshotError: null });
  } catch (error: unknown) {
    logError(`Build workspace snapshot of challenge ${challenge.id}`, error);
    return writeSnapshot(deps, challenge.id, { snapshotId: challenge.snapshotId, snapshotState: "failed", snapshotAt: deps.now().toISOString(), snapshotError: summarizeBuildError(error) });
  }
}

/** One run: the first due challenge (registry order, then uploads newest first) is claimed and built. */
export async function runSnapshotJob(deps: SnapshotJobDeps): Promise<SnapshotJobResult> {
  const challenges = await deps.challenges.list();
  const now = deps.now();
  const due = challenges.find((challenge) => isDue(challenge, now));
  if (due === undefined) return { checked: challenges.length, built: null, failed: null };
  const claimed = await claim(deps, due);
  if (claimed === null) return { checked: challenges.length, built: null, failed: null };
  const done = await buildSnapshot(deps, claimed);
  return { checked: challenges.length, built: done.snapshotState === "ready" ? done.id : null, failed: done.snapshotState === "failed" ? done.id : null };
}

/** Retry on the status chip: queues a failed (or stalled) build again. False when someone saved first. */
export async function queueSnapshot(challenges: Pick<ChallengeCatalog, "save">, challenge: Challenge, now: Date): Promise<boolean> {
  const next: Challenge = { ...challenge, snapshotState: "pending", snapshotAt: now.toISOString(), snapshotError: null, version: challenge.version + 1, updatedAt: now.toISOString() };
  return challenges.save(next, challenge.version);
}
