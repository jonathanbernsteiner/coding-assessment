/** Who reviewed each submission: the names behind its verdicts, oldest verdict first, each person once. Pure. */
import type { Verdict } from "../verdicts/schema.ts";

export const NO_REVIEWERS: ReadonlyMap<string, readonly string[]> = new Map();

/** By invite token; a submission without a verdict has no entry. */
export function reviewerNamesOf(verdicts: readonly Verdict[]): ReadonlyMap<string, readonly string[]> {
  const ordered = verdicts.toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const tokens = [...new Set(ordered.map((verdict) => verdict.token))];
  return new Map(
    tokens.map((token) => {
      const own = ordered.filter((verdict) => verdict.token === token);
      const byId = new Map(own.map((verdict) => [verdict.reviewer.id, verdict.reviewer.name]));
      return [token, [...byId.values()]];
    }),
  );
}

/** "AL" for Ada Lovelace, "M" for Max: what a reviewer's round avatar shows. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word !== "");
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}
