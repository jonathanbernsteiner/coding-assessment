import { type Actor, SHARED_REVIEWER } from "../history/actor.ts";
import { hasReviewerSession } from "./reviewer-session.ts";

/**
 * Who acts on a reviewer page: the name on verdicts and in the candidate history. Null without a
 * valid session. Until team logins name each person, everyone behind the shared password is
 * "Reviewer"; this is the one place to switch to the session's user.
 */
export async function currentReviewer(): Promise<Actor | null> {
  return (await hasReviewerSession()) ? SHARED_REVIEWER : null;
}
