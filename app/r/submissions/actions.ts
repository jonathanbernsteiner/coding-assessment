"use server";

import { revalidatePath } from "next/cache";
import { loadConfig } from "../../../lib/config.ts";
import { DecisionError } from "../../../lib/decisions/rules.ts";
import { DECISION_MESSAGES } from "../../../lib/decisions/texts.ts";
import { decisionInputSchema, type DecisionKey } from "../../../lib/decisions/schema.ts";
import { setDecision } from "../../../lib/decisions/service.ts";
import { logError } from "../../../lib/log.ts";
import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";
import { findInviteByReviewId } from "../../../lib/server/review-page.ts";
import { createStores } from "../../../lib/storage/stores.ts";

export type DecisionResult = { readonly ok: true; readonly decision: DecisionKey } | { readonly ok: false; readonly message: string };

const failure = (message: string) => ({ ok: false, message }) as const;

/** Every page that shows the decision or the Controlled status it makes: their router cache goes with the save. */
const DECISION_PATHS: readonly (readonly [string, "page" | "layout"])[] = [
  ["/r/dashboard", "page"],
  ["/r/submissions", "page"],
  ["/r/roles/[roleId]", "page"],
  ["/r/assessments/[id]", "page"],
  ["/r/[reviewId]", "page"],
];

/**
 * The Decision dropdown of the Submissions table: Pending, Advance or Reject on one submission,
 * named by its review id (the invite token never reaches the browser). Reviewer login required.
 */
export async function setDecisionAction(rawReviewId: unknown, rawDecision: unknown): Promise<DecisionResult> {
  const reviewer = await currentReviewer();
  if (reviewer === null) return failure(DECISION_MESSAGES.loggedOut);
  const id = reviewIdSchema.safeParse(rawReviewId);
  if (!id.success) return failure(DECISION_MESSAGES.notFound);
  const decision = decisionInputSchema.safeParse(rawDecision);
  if (!decision.success) return failure(decision.error.issues[0]?.message ?? DECISION_MESSAGES.unexpected);
  try {
    const stores = createStores(loadConfig().storage, reviewer);
    const invite = await findInviteByReviewId(stores, id.data);
    if (invite === null) return failure(DECISION_MESSAGES.notFound);
    // No refresh() here: the dropdown already shows the choice and refreshes the page once this has answered.
    const set = await setDecision({ ...stores, now: () => new Date() }, invite.token, decision.data, reviewer);
    for (const [path, type] of DECISION_PATHS) revalidatePath(path, type);
    return { ok: true, decision: set };
  } catch (error: unknown) {
    if (error instanceof DecisionError) return failure(error.message);
    logError("Set decision action", error);
    return failure(DECISION_MESSAGES.unexpected);
  }
}
