"use server";

import { z } from "zod";
import { ADMIN_MESSAGES } from "../../../lib/admin/errors.ts";
import { CHALLENGE_MESSAGES, changeChallenge, type ChallengeResult } from "../../../lib/challenges/change.ts";
import { challengeTitleSchema } from "../../../lib/challenges/schema.ts";
import { hasReviewerSession } from "../../../lib/server/reviewer-session.ts";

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
