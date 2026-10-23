import { open, stat, unlink } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { hasErrorCode } from "./fs-errors.ts";

const RETRY_DELAY_MS = 10;
const ACQUIRE_TIMEOUT_MS = 5_000;
/** A lock file older than this belongs to a crashed process. Saves hold it for milliseconds. */
const STALE_LOCK_MS = 10_000;

async function isStaleLock(lockPath: string): Promise<boolean> {
  try {
    const info = await stat(lockPath);
    return Date.now() - info.mtimeMs > STALE_LOCK_MS;
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return false;
    throw error;
  }
}

/** Another process may already have removed the lock (a stale one, or ours after a stall); that is fine. */
async function removeLock(lockPath: string): Promise<void> {
  try {
    await unlink(lockPath);
  } catch (error: unknown) {
    if (!hasErrorCode(error, "ENOENT")) throw error;
  }
}

async function acquire(lockPath: string, deadline: number): Promise<void> {
  try {
    const handle = await open(lockPath, "wx");
    await handle.close();
  } catch (error: unknown) {
    if (!hasErrorCode(error, "EEXIST")) throw error;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for lock ${lockPath}`);
    if (await isStaleLock(lockPath)) await removeLock(lockPath);
    await sleep(RETRY_DELAY_MS);
    return acquire(lockPath, deadline);
  }
}

/**
 * Runs `work` while holding an exclusive lock file. Works across processes
 * (next dev, scripts) and across module copies inside one Next.js server.
 */
export async function withFileLock<T>(lockPath: string, work: () => Promise<T>): Promise<T> {
  await acquire(lockPath, Date.now() + ACQUIRE_TIMEOUT_MS);
  try {
    return await work();
  } finally {
    await removeLock(lockPath);
  }
}
