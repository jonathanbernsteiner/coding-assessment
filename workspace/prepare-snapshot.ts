import { PREPARE_TIMEOUT_MS } from "./config.ts";
import { provisionWorkspace } from "./provision.ts";
import { errorMessage } from "./run-script.ts";
import { bootFreshSandbox, stopAfterFailure } from "./sandbox.ts";

/**
 * Builds a sandbox with repo, Python env, AI CLIs and OpenVSCode Server installed,
 * then snapshots it. The sandbox stops by itself once the snapshot is taken.
 * Each candidate gets a fresh connection token when the editor starts, so the snapshot holds no secret.
 */
export interface PrepareSnapshotOptions {
  /** Milliseconds until the snapshot expires; 0 keeps it forever. Omitted: the platform default. */
  readonly expirationMs?: number;
}

export async function prepareSnapshot(options: PrepareSnapshotOptions = {}): Promise<string> {
  const sandbox = await bootFreshSandbox(PREPARE_TIMEOUT_MS);
  try {
    await provisionWorkspace(sandbox);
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
