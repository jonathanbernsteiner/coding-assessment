"use server";

import { z } from "zod";
import { ADMIN_MESSAGES } from "../../../lib/admin/errors.ts";
import { challengePath } from "../../../lib/challenges/catalog.ts";
import { CHALLENGE_MESSAGES, challengeIdInput, changeChallenge, type ChallengeResult } from "../../../lib/challenges/change.ts";
import { UnknownChallengeError } from "../../../lib/challenges/registry.ts";
import { challengeTitleSchema } from "../../../lib/challenges/schema.ts";
import { loadConfig } from "../../../lib/config.ts";
import { logError, logInfo } from "../../../lib/log.ts";
import { hasReviewerSession } from "../../../lib/server/reviewer-session.ts";
import { COPY_MESSAGES, copyChallengeToRole, copyFormSchema } from "../../../lib/services/challenge-copy.ts";
import { UploadError } from "../../../lib/services/challenge-upload.ts";
import { createStores } from "../../../lib/storage/stores.ts";

/** Rename on the card menu: the title the candidate pages, cards and emails show. */
export async function renameChallengeAction(rawId: unknown, rawVersion: unknown, rawTitle: unknown): Promise<ChallengeResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const title = challengeTitleSchema.safeParse(rawTitle);
  if (!title.success) return { ok: false, message: title.error.issues[0]?.message ?? "Enter a title." };
  return changeChallenge(rawId, rawVersion, (current) => ({ ...current, title: title.data }));
}

/** Archive or Unarchive on the card menu: an archived challenge takes no new invites and sits under "Show archived". */
export async function setChallengeArchivedAction(rawId: unknown, rawVersion: unknown, rawIsArchived: unknown): Promise<ChallengeResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const isArchived = z.boolean().safeParse(rawIsArchived);
  if (!isArchived.success) return { ok: false, message: CHALLENGE_MESSAGES.changed };
  return changeChallenge(rawId, rawVersion, (current, now) => ({ ...current, archivedAt: isArchived.data ? now.toISOString() : null }));
}

export type CopyResult = { readonly ok: true; readonly href: string } | { readonly ok: false; readonly message: string };

/** Copy to role on the card menu: the assessment for another role, no new upload. */
export async function copyChallengeAction(rawId: unknown, rawForm: unknown): Promise<CopyResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const id = challengeIdInput.safeParse(rawId);
  if (!id.success) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
  const form = copyFormSchema.safeParse(rawForm);
  if (!form.success) return { ok: false, message: form.error.issues[0]?.message ?? COPY_MESSAGES.role };
  try {
    const stores = createStores(loadConfig().storage);
    const copy = await copyChallengeToRole({ challenges: stores.challenges, roles: stores.roles, artifacts: stores.artifacts, now: () => new Date() }, id.data, form.data);
    logInfo(`Challenge ${id.data}: copied to ${copy.id} for role "${copy.role}"`);
    return { ok: true, href: challengePath(copy.id, "configuration") };
  } catch (error: unknown) {
    if (error instanceof UploadError) return { ok: false, message: error.message };
    if (error instanceof UnknownChallengeError) return { ok: false, message: CHALLENGE_MESSAGES.unknown };
    logError("Copy an assessment to a role", error);
    return { ok: false, message: ADMIN_MESSAGES.unexpected };
  }
}
