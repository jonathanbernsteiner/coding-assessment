import type { Challenge } from "../lib/challenges/schema.ts";
import { DISK_STARTER_SOURCE, type StarterSource } from "../lib/challenges/starter-source.ts";
import { PREPARE_TIMEOUT_MS } from "./config.ts";
import { provisionWorkspace } from "./provision.ts";
import { errorMessage } from "./run-script.ts";
import { bootFreshSandbox, stopAfterFailure } from "./sandbox.ts";

export interface PrepareSnapshotOptions {
  /** Milliseconds until the snapshot expires; 0 keeps it forever. Omitted: the platform default. */
  readonly expirationMs?: number;
  /** Where the starter files come from; the repo folder by default. */
  readonly starter?: StarterSource;
}

/**
 * Builds a sandbox with the challenge's repo, Python env, AI CLIs and OpenVSCode Server installed,
 * then snapshots it: one snapshot per challenge. The sandbox stops by itself once the snapshot is
 * taken. Each candidate gets a fresh connection token when the editor starts, so the snapshot holds no secret.
 */
export async function prepareSnapshot(challenge: Pick<Challenge, "id" | "title" | "starterArchive">, options: PrepareSnapshotOptions = {}): Promise<string> {
  const sandbox = await bootFreshSandbox(PREPARE_TIMEOUT_MS);
  try {
    await provisionWorkspace(sandbox, challenge, options.starter ?? DISK_STARTER_SOURCE);
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }

  try {
    const snapshot = await sandbox.snapshot({ expiration: options.expirationMs });
    return snapshot.snapshotId;
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, new Error(`Snapshot of ${sandbox.name} failed: ${errorMessage(error)}`));
  }
}
