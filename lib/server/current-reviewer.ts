import { type Actor, SHARED_REVIEWER } from "../history/actor.ts";
import { currentActor } from "./reviewer-session.ts";

/**
 * Who acts on a reviewer page: the name on notes, decisions and in the candidate history. Null without a
 * valid login. A team member is themselves; the shared break-glass password is "Reviewer".
 */
export async function currentReviewer(): Promise<Actor | null> {
  const actor = await currentActor();
  if (actor === null) return null;
  return actor.kind === "member" ? { id: actor.member.id, name: actor.member.name } : SHARED_REVIEWER;
}
