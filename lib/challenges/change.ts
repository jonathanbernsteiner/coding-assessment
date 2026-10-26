/**
 * One change to a challenge record from the admin pages: read at the version the page saw, apply
 * the change, save with compare and set. The server actions check the login, then call this.
 */
import { z } from "zod";
import { ADMIN_MESSAGES } from "../admin/errors.ts";
import { loadConfig } from "../config.ts";
import { logError } from "../log.ts";
import { createStores } from "../storage/stores.ts";
import { UnknownChallengeError } from "./registry.ts";
import { type Challenge, challengeIdSchema } from "./schema.ts";

export type ChallengeResult = { readonly ok: true; readonly challenge: Challenge } | { readonly ok: false; readonly message: string };

export const CHALLENGE_MESSAGES = {
  unknown: "This assessment does not exist any more. Reload the page.",
  changed: "Someone changed this assessment in the meantime. Reload the page.",
  runChanged: "This run changed in the meantime. Reload the page.",
  runName: "Enter a name for the run.",
  checkForm: "Check the form and try again.",
} as const;

export const challengeIdInput = z.string(CHALLENGE_MESSAGES.unknown).pipe(challengeIdSchema);
const versionInput = z.number(CHALLENGE_MESSAGES.changed).int(CHALLENGE_MESSAGES.changed).positive(CHALLENGE_MESSAGES.changed);

/** Reads the record at the version the page saw, applies `change` and saves it (compare and set). */
export async function changeChallenge(rawId: unknown, rawVersion: unknown, change: (current: Challenge, now: Date) => Challenge): Promise<ChallengeResult> {
  const id = challengeIdInput.safeParse(rawId);
  if (!id.success) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
  const version = versionInput.safeParse(rawVersion);
  if (!version.success) return { ok: false, message: CHALLENGE_MESSAGES.changed };
  try {
    const { challenges } = createStores(loadConfig().storage);
    const current = await challenges.get(id.data);
    if (current.version !== version.data) return { ok: false, message: CHALLENGE_MESSAGES.changed };
    const now = new Date();
    const next: Challenge = { ...change(current, now), version: current.version + 1, updatedAt: now.toISOString() };
    if (!(await challenges.save(next, current.version))) return { ok: false, message: CHALLENGE_MESSAGES.changed };
    return { ok: true, challenge: next };
  } catch (error: unknown) {
    if (error instanceof UnknownChallengeError) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
    logError("Change challenge", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}
