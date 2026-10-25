import { z } from "zod";
import { actorSchema } from "../history/actor.ts";
import { inviteTokenSchema } from "../invite/schema.ts";

/** The Yes / No of verdicts given before Oct 25. New notes carry none. */
export const VERDICT_DECISIONS = ["yes", "no"] as const;
export type VerdictDecision = (typeof VERDICT_DECISIONS)[number];
export const VERDICT_LABELS: Readonly<Record<VerdictDecision, string>> = { yes: "Yes", no: "No" };

export const MAX_NOTE_LENGTH = 4_000;
export const NOTE_EMPTY_MESSAGE = "Write a note first.";
const NOTE_TOO_LONG_MESSAGE = `Keep the note under ${MAX_NOTE_LENGTH} characters.`;

const isoDate = z.iso.datetime();
const noteSchema = z.string(NOTE_TOO_LONG_MESSAGE).trim().max(MAX_NOTE_LENGTH, NOTE_TOO_LONG_MESSAGE);

export const verdictSchema = z.object({
  token: inviteTokenSchema,
  /** Who wrote it. Only they may change it; each reviewer has their own. */
  reviewer: actorSchema,
  /** Only on rows saved before Oct 25: the reviewer's Yes or No then. A new note leaves it out. */
  decision: z.enum(VERDICT_DECISIONS).optional(),
  /** Empty only on an old Yes given without a note. */
  note: noteSchema,
  createdAt: isoDate,
  updatedAt: isoDate,
  /** Raised by one on every saved change; saves compare it, like an invite's version. */
  version: z.number().int().positive(),
});
/** One reviewer's note on one submission (the stored row keeps its old name). */
export type Verdict = z.infer<typeof verdictSchema>;

export const noteFormSchema = z.object({
  note: z.string(NOTE_EMPTY_MESSAGE).trim().max(MAX_NOTE_LENGTH, NOTE_TOO_LONG_MESSAGE),
});

/**
 * A note that still counts: it has text, or it is a verdict from before Oct 25 (its Yes or No). A note
 * its author emptied is deleted: the row stays (the history keeps it; the hosted role cannot delete rows)
 * but no list, avatar or panel shows it.
 */
export const isKeptNote = (note: Pick<Verdict, "note" | "decision">): boolean => note.note !== "" || note.decision !== undefined;
export type NoteForm = z.infer<typeof noteFormSchema>;
