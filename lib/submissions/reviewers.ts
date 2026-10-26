/**
 * Who reviewed each submission: whoever set the decision Advance
 * or Reject and whoever saved a note, oldest first, each person once. A note is a row of the verdict
 * store; only its token, author and time are read, whatever else it holds. Pure.
 */
import { DEFAULT_DECISION, type DecisionKey } from "../decisions/schema.ts";

export { initialsOf } from "../team/display-name.ts";

export interface Reviewer {
  readonly id: string;
  readonly name: string;
  /** What their avatar shows (Settings > Individual); missing: the initials of the name (lib/team/display-name.ts). */
  readonly displayName?: string | null;
}

/** What a note (a stored verdict row) tells about its author. */
export interface NoteMark {
  readonly token: string;
  readonly reviewer: Reviewer;
  readonly createdAt: string;
}

/** What a stored decision tells about who set it. */
export interface DecisionMark {
  readonly token: string;
  readonly decision: DecisionKey;
  readonly decidedBy: Reviewer;
  readonly decidedAt: string;
}

export const NO_REVIEWERS: ReadonlyMap<string, readonly Reviewer[]> = new Map();

interface Mark {
  readonly token: string;
  readonly reviewer: Reviewer;
  readonly at: string;
}

/** By invite token; a submission nobody decided on or wrote about has no entry. A decision set back to Pending names nobody. */
export function reviewersOf(notes: readonly NoteMark[], decisions: readonly DecisionMark[]): ReadonlyMap<string, readonly Reviewer[]> {
  const marks: readonly Mark[] = [
    ...notes.map((note) => ({ token: note.token, reviewer: note.reviewer, at: note.createdAt })),
    ...decisions.filter((record) => record.decision !== DEFAULT_DECISION).map((record) => ({ token: record.token, reviewer: record.decidedBy, at: record.decidedAt })),
  ].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const tokens = [...new Set(marks.map((mark) => mark.token))];
  return new Map(
    tokens.map((token) => {
      const byId = new Map(marks.filter((mark) => mark.token === token).map((mark) => [mark.reviewer.id, mark.reviewer]));
      return [token, [...byId.values()]];
    }),
  );
}

/** Every reviewer in these lists, each once, by name: the Reviewer filter's options. */
export function everyReviewer(lists: readonly (readonly Reviewer[])[]): readonly Reviewer[] {
  const byId = new Map(lists.flat().map((reviewer) => [reviewer.id, reviewer]));
  return [...byId.values()].toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * The reviewers as the team knows them now (by member id): the member's current name and the display name each chose; someone no longer on the team keeps the name stamped on the note or decision, and the initials.
 */
export function withDisplayNames(reviewers: ReadonlyMap<string, readonly Reviewer[]>, displayNames: ReadonlyMap<string, string>, names: ReadonlyMap<string, string> = new Map()): ReadonlyMap<string, readonly Reviewer[]> {
  const current = (reviewer: Reviewer): Reviewer => ({ ...reviewer, name: names.get(reviewer.id) ?? reviewer.name, displayName: displayNames.get(reviewer.id) ?? null });
  return new Map([...reviewers].map(([token, list]) => [token, list.map(current)]));
}
