import { setTimeout as sleep } from "node:timers/promises";
import { EXPIRY_GRACE_MS } from "./constants.ts";
import { readConnection } from "./connection.ts";
import { aliasPaths, type ClientPaths } from "./paths.ts";
import { removeHost } from "./ssh-config-file.ts";

/** setTimeout holds at most about 24 days; the wait is re-checked in steps well below that. */
const MAX_SLEEP_MS = 60 * 60_000;

/**
 * Sleeps until the alias's time is up (re-reading it, in case a later connect moved it), then removes
 * the block and keys. Gone already (disconnect) means there is nothing left to do.
 */
export async function runExpire(paths: ClientPaths, alias: string): Promise<void> {
  const connection = await readConnection(aliasPaths(paths, alias).connection).catch(() => null);
  if (connection === null) return;
  const waitMs = connection.expiresAt.getTime() + EXPIRY_GRACE_MS - Date.now();
  if (waitMs <= 0) return removeHost(paths, alias);
  await sleep(Math.min(waitMs, MAX_SLEEP_MS));
  return runExpire(paths, alias);
}
