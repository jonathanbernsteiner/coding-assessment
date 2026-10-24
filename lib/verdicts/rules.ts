/** Who may change a verdict and what a change makes of it. Pure. */
import type { Actor } from "../history/actor.ts";
import type { NewInviteEvent } from "../history/events.ts";
import type { Verdict, VerdictForm } from "./schema.ts";

/** Texts the review page shows for a refused verdict. */
export const VERDICT_MESSAGES = {
  notFound: "This submission no longer exists. Reload the page.",
  notSubmitted: "A verdict can be given once the candidate has submitted.",
  notYours: "Only the reviewer who gave this verdict can change it.",
  changed: "Your verdict changed in another tab. Reload the page and try again.",
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

/** An error whose message is safe to show on the review page. */
export class VerdictError extends Error {
  name = "VerdictError";
}

/** A verdict belongs to whoever gave it. */
export const canEdit = (verdict: Verdict, reviewer: Actor) => verdict.reviewer.id === reviewer.id;

/** The reviewer's own verdict, if they gave one. */
export const ownVerdict = (verdicts: readonly Verdict[], reviewer: Actor) => verdicts.find((verdict) => canEdit(verdict, reviewer)) ?? null;

/** A first verdict, or the reviewer's own one changed (version raised by one). Refuses someone else's. */
export function nextVerdict(current: Verdict | null, form: VerdictForm, reviewer: Actor, token: string, now: Date): Verdict {
  if (current !== null && !canEdit(current, reviewer)) throw new VerdictError(VERDICT_MESSAGES.notYours);
  const at = now.toISOString();
  const decided = { reviewer, decision: form.decision, note: form.note, updatedAt: at };
  if (current === null) return { token, ...decided, createdAt: at, version: 1 };
  return { ...current, ...decided, version: current.version + 1 };
}

/** The history line of a saved verdict; each change of it is its own event. */
export function verdictEvent(verdict: Verdict, isEdit: boolean): NewInviteEvent {
  const { token, reviewer, decision, note, updatedAt, version } = verdict;
  return { token, type: "verdict", key: `verdict:${reviewer.id}:${version}`, at: updatedAt, actor: reviewer, decision, note, isEdit };
}
