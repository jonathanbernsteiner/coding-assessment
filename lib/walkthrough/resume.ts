/**
 * Where a submitted invite's video walkthrough stands, for the candidate pages, the candidate
 * dashboard and the company side. A candidate who leaves the record page can come back and finish it, with
 * everything recorded so far kept and no fresh explore time. Pure.
 */
import { hasStatus, type Invite, type InviteIn } from "../invite/schema.ts";

type SubmittedState = InviteIn<"submitted">["state"];
type WalkthroughState = Pick<SubmittedState, "walkthrough" | "exploreStartedAt">;

/**
 * intro: the record page never opened (intro and breather first). record: the record page opened
 * once or a take started, so coming back goes straight to it. done: the walkthrough is submitted.
 */
export type WalkthroughStep = "intro" | "record" | "done";

export function walkthroughStepOf(state: WalkthroughState): WalkthroughStep {
  if (state.walkthrough?.status === "submitted") return "done";
  return state.walkthrough !== null || state.exploreStartedAt !== null ? "record" : "intro";
}

/** The code is in, the video walkthrough is not (yet): the dashboard and the company side say "Video missing". */
export function isVideoMissing(invite: Invite): boolean {
  return hasStatus(invite, "submitted") && walkthroughStepOf(invite.state) !== "done";
}

/**
 * Explore time left on the record page. The clock starts when the page first opens and keeps
 * running while the candidate is away, so coming back continues it, or skips it once it is used.
 */
export function exploreLeftMs(exploreStartedAt: string | null, exploreMs: number, now: Date): number {
  if (exploreStartedAt === null) return exploreMs;
  return Math.max(0, exploreMs - (now.getTime() - Date.parse(exploreStartedAt)));
}
