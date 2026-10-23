import { createHash } from "node:crypto";
import { z } from "zod";
import type { InviteIn } from "../invite/schema.ts";

const REVIEW_ID_CHARS = 24;
const VERSION_CHARS = 16;

/** 24 hex characters, derived from the invite token but not reversible to it. */
export const reviewIdSchema = z.string().regex(/^[0-9a-f]{24}$/, "Invalid review id");

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** The candidate's review page id: stable, and a review link never reveals the candidate's own link. */
export function reviewIdFor(token: string): string {
  return sha256(`review:${token}`).slice(0, REVIEW_ID_CHARS);
}

/**
 * What the clips and transcripts are cut from: the walkthrough's submit, takes and offsets.
 * Retention deleting the video later does not change it.
 */
export function walkthroughVersionOf(invite: InviteIn<"submitted">): string {
  const { walkthrough } = invite.state;
  const recorded = walkthrough === null ? null : { submittedAt: walkthrough.submittedAt, takes: walkthrough.takes, questions: walkthrough.questions };
  return sha256(JSON.stringify({ submittedAt: invite.state.submittedAt, walkthrough: recorded })).slice(0, VERSION_CHARS);
}
