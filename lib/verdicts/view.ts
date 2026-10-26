/** The reviewers' notes as the review page's Feedback panel lists them. Pure. */
import type { Actor } from "../history/actor.ts";
import { formatDateTime } from "../format/dates.ts";
import { initialsOf } from "../team/display-name.ts";
import { canEdit } from "./rules.ts";
import { isKeptNote, type Verdict } from "./schema.ts";
import { VERDICT_LABELS } from "./texts.ts";

export interface NoteView {
  readonly reviewerId: string;
  readonly name: string;
  /** What the round avatar shows: the member's display name ("JB"), else the initials of the name. */
  readonly initials: string;
  readonly text: string;
  /** When it was written or last changed: "Oct 23, 2:45 PM PDT". */
  readonly when: string;
  readonly at: string;
  readonly isEdited: boolean;
  /** The logged in reviewer's own: the one they can change. */
  readonly isMine: boolean;
  /** "Yes" or "No" on a row saved by an older version, when the panel still asked for a verdict; null on a note. */
  readonly earlierVerdict: string | null;
}

const newestFirst = (a: Verdict, b: Verdict) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

/**
 * Every note, newest first; old verdict rows show as notes with their Yes or No beside them. `displayNames` and `names`
 * by member id (lib/team/display-name.ts): the author as the team knows them now, else as stamped.
 */
export function noteViews(notes: readonly Verdict[], reviewer: Actor | null, displayNames: ReadonlyMap<string, string> = new Map(), names: ReadonlyMap<string, string> = new Map()): readonly NoteView[] {
  return notes.filter(isKeptNote).toSorted(newestFirst).map((note) => ({
    reviewerId: note.reviewer.id,
    name: names.get(note.reviewer.id) ?? note.reviewer.name,
    initials: displayNames.get(note.reviewer.id) ?? initialsOf(note.reviewer.name),
    text: note.note,
    when: formatDateTime(note.updatedAt),
    at: note.updatedAt,
    isEdited: note.updatedAt !== note.createdAt,
    isMine: reviewer !== null && canEdit(note, reviewer),
    earlierVerdict: note.decision === undefined ? null : VERDICT_LABELS[note.decision],
  }));
}
