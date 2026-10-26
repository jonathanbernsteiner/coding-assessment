/**
 * A reviewer's note on one submission. One per reviewer, stored in the `verdicts` table as before; rows saved by an older version keep
 * their Yes or No as `decision` and show as notes with that earlier verdict beside them.
 */
import { z } from "zod";
import { actorSchema } from "../history/actor.ts";
import { inviteTokenSchema } from "../invite/schema.ts";
import { NOTE_MESSAGES } from "./texts.ts";

/** The Yes / No of verdicts given by an older version. New notes carry none. */
export const VERDICT_DECISIONS = ["yes", "no"] as const;
export type VerdictDecision = (typeof VERDICT_DECISIONS)[number];
export const MAX_NOTE_LENGTH = 4_000;
const NOTE_TOO_LONG_MESSAGE = NOTE_MESSAGES.tooLong(MAX_NOTE_LENGTH);

const isoDate = z.iso.datetime();
const noteSchema = z.string(NOTE_TOO_LONG_MESSAGE).trim().max(MAX_NOTE_LENGTH, NOTE_TOO_LONG_MESSAGE);

export const verdictSchema = z.object({
  token: inviteTokenSchema,
  /** Who wrote it. Only they may change it; each reviewer has their own. */
  reviewer: actorSchema,
  /** Only on rows saved by an older version: the reviewer's Yes or No then. A new note leaves it out. */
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

/** The note box on the review page, checked at the boundary with the messages it shows. An empty note deletes the reviewer's own. */
export const noteFormSchema = z.object({
  note: z.string(NOTE_MESSAGES.empty).trim().max(MAX_NOTE_LENGTH, NOTE_TOO_LONG_MESSAGE),
});

/**
 * A note that still counts: it has text, or it is a verdict from an older version (its Yes or No). A note
 * its author emptied is deleted: the row stays (the history keeps it; the hosted role cannot delete rows)
 * but no list, avatar or panel shows it.
 */
export const isKeptNote = (note: Pick<Verdict, "note" | "decision">): boolean => note.note !== "" || note.decision !== undefined;
export type NoteForm = z.infer<typeof noteFormSchema>;
