/** What a set makes of a decision and how it is logged. Pure. */
import type { Actor } from "../history/actor.ts";
import type { NewInviteEvent } from "../history/events.ts";
import type { DecisionKey, DecisionRecord } from "./schema.ts";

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
