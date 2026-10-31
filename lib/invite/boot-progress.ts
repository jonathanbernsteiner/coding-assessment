import { SECOND_MS } from "./timer.ts";

/**
 * The seconds counter under step 1 while the workspace page waits for the boot.
 * The boot is one server action (services/boot.ts) that reports nothing until it is done, about 3 s,
 * so the card claims no phase and no estimate: only the time since the boot started, which is real
 * (the invite's booting.since, or the Boot click).
 */

/** "39s": whole seconds since the boot started. Rounds down, so a second counts once it is over. */
export function formatBootSeconds(elapsedMs: number): string {
  return `${Math.floor(Math.max(0, elapsedMs) / SECOND_MS)}s`;
}
