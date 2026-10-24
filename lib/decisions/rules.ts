/** What a set makes of a decision and how it is logged. Pure. */
import type { Actor } from "../history/actor.ts";
import type { NewInviteEvent } from "../history/events.ts";
import type { DecisionKey, DecisionRecord } from "./schema.ts";

/** Texts the Submissions page shows for a refused decision. */
export const DECISION_MESSAGES = {
  notFound: "This submission no longer exists. Reload the page.",
  notSubmitted: "A decision can be made once the candidate has submitted.",
  changed: "The decision changed in another tab. Reload the page and try again.",
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

/** An error whose message is safe to show on the page. */
export class DecisionError extends Error {
  name = "DecisionError";
}

/** The first record, or the current one replaced (version raised by one). */
export function nextDecision(current: DecisionRecord | null, decision: DecisionKey, actor: Actor, token: string, now: Date): DecisionRecord {
  return { token, decision, decidedBy: actor, decidedAt: now.toISOString(), version: (current?.version ?? 0) + 1 };
}

/** The history line of a saved decision; each change is its own event. */
export function decisionEvent(record: DecisionRecord): NewInviteEvent {
  const { token, decision, decidedBy, decidedAt, version } = record;
  return { token, type: "decision", key: `decision:${version}`, at: decidedAt, actor: decidedBy, decision };
}
