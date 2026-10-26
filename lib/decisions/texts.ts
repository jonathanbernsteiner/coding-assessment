/** What the decision code says to the team: the labels and the refusals. Pure. */
import type { DecisionKey } from "./schema.ts";

export const DECISION_LABELS: Readonly<Record<DecisionKey, string>> = { pending: "Pending", advance: "Advance", reject: "Reject" };

/** The Decision dropdown sent something else. */
export const DECISION_MESSAGE = "Choose Pending, Advance or Reject.";

/** Texts the Submissions page shows for a refused decision. */
export const DECISION_MESSAGES = {
  notFound: "This submission no longer exists. Reload the page.",
  notSubmitted: "A decision can be made once the candidate has submitted.",
  changed: "The decision changed in another tab. Reload the page and try again.",
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;
