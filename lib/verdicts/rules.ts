/** Who may change a note and what a change makes of it. Pure. */
import type { Actor } from "../history/actor.ts";
import type { NewInviteEvent } from "../history/events.ts";
import { isKeptNote, type NoteForm, type Verdict } from "./schema.ts";

/** Texts the review page shows for a refused note. */
export const NOTE_MESSAGES = {
  notFound: "This submission no longer exists. Reload the page.",
  notSubmitted: "Notes can be added once the candidate has submitted.",
  notYours: "Only the reviewer who wrote this note can change it.",
  changed: "Your note changed in another tab. Reload the page and try again.",
  empty: "Write a note first.",
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

/** An error whose message is safe to show on the review page. */
export class NoteError extends Error {
  name = "NoteError";
}

/** A note belongs to whoever wrote it. */
export const canEdit = (note: Verdict, reviewer: Actor) => note.reviewer.id === reviewer.id;

/** The reviewer's own note row, if they ever wrote one (also an emptied one: its version goes on). */
export const ownNote = (notes: readonly Verdict[], reviewer: Actor) => notes.find((note) => canEdit(note, reviewer)) ?? null;

/**
 * A first note, or the reviewer's own one changed (version raised by one). An old row keeps its
 * earlier Yes or No: the text changes, the record of what they said then does not. Refuses someone else's.
 */
export function nextNote(current: Verdict | null, form: NoteForm, reviewer: Actor, token: string, now: Date): Verdict {
  if (current !== null && !canEdit(current, reviewer)) throw new NoteError(NOTE_MESSAGES.notYours);
  const at = now.toISOString();
  if (current === null || !isKeptNote(current)) {
    // Nothing to delete: an empty box writes nothing.
    if (form.note === "") throw new NoteError(NOTE_MESSAGES.empty);
    return current === null ? { token, reviewer, note: form.note, createdAt: at, updatedAt: at, version: 1 } : { ...current, reviewer, note: form.note, createdAt: at, updatedAt: at, version: current.version + 1 };
  }
  if (form.note === "") {
    // Emptying deletes the note, an old Yes or No with it (the database refuses a No without a note).
    const { decision: _dropped, ...rest } = current;
    return { ...rest, reviewer, note: "", updatedAt: at, version: current.version + 1 };
  }
  return { ...current, reviewer, note: form.note, updatedAt: at, version: current.version + 1 };
}

/** The history line of a saved note; each change of it is its own event. */
export function noteEvent(note: Verdict, isEdit: boolean): NewInviteEvent {
  const { token, reviewer, updatedAt, version } = note;
  return { token, type: "verdict", key: `verdict:${reviewer.id}:${version}`, at: updatedAt, actor: reviewer, note: note.note, isEdit };
}
