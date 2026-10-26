/** What the notes code says to the team: the old verdict labels and the refusals. Pure. */
import type { VerdictDecision } from "./schema.ts";

export const VERDICT_LABELS: Readonly<Record<VerdictDecision, string>> = { yes: "Yes", no: "No" };

/** Texts the review page shows for a refused note. */
export const NOTE_MESSAGES = {
  notFound: "This submission no longer exists. Reload the page.",
  notSubmitted: "Notes can be added once the candidate has submitted.",
  notYours: "Only the reviewer who wrote this note can change it.",
  changed: "Your note changed in another tab. Reload the page and try again.",
  empty: "Write a note first.",
  tooLong: (max: number) => `Keep the note under ${max} characters.`,
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;
