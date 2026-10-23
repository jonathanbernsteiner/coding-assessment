"use server";

import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { findInviteByReviewId, reviewerStores } from "../../../lib/server/review-page.ts";
import { hasReviewerSession } from "../../../lib/server/reviewer-session.ts";
import { transcribeAfterResponse } from "../../../lib/server/transcription-trigger.ts";

export interface RetryResult {
  readonly ok: boolean;
  /** Why the retry did not start, for the reviewer; null when it did. */
  readonly message: string | null;
}

const UNKNOWN_SUBMISSION = "This submission no longer exists.";
const LOGGED_OUT = "Your reviewer session ended. Reload the page and log in again.";

/**
 * The review page's Retry: cuts and transcribes the walkthrough again from the start, after the
 * response, the same way the trigger after a walkthrough does. The page polls for the new run.
 */
export async function retryTranscriptionAction(rawReviewId: unknown): Promise<RetryResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: LOGGED_OUT };
  const id = reviewIdSchema.safeParse(rawReviewId);
  if (!id.success) return { ok: false, message: UNKNOWN_SUBMISSION };
  const invite = await findInviteByReviewId(reviewerStores(), id.data);
  if (invite === null) return { ok: false, message: UNKNOWN_SUBMISSION };
  transcribeAfterResponse(invite.token, "force");
  return { ok: true, message: null };
}
