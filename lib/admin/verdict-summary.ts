/** The reviewers' verdicts on a submission, summed up for a card chip and the Verdict filter. Pure. */
import type { VerdictChip } from "./board.ts";

/** What the summary reads of a stored verdict. */
export interface VerdictVote {
  readonly token: string;
  readonly decision: "yes" | "no";
}

/** Filter keys: everyone said Yes, everyone said No, or the reviewers disagree. */
export const VERDICT_KEYS = { yes: "yes", no: "no", split: "split" } as const;

const TONES = { yes: "success", no: "danger", split: "progress" } as const;
const LABELS = { yes: "Yes", no: "No", split: "Split" } as const;

/** "Yes", "2 Yes", or "1 Yes · 1 No" when the reviewers disagree. */
function chipOf(yes: number, no: number): VerdictChip {
  if (no === 0) return { key: VERDICT_KEYS.yes, label: yes === 1 ? LABELS.yes : `${yes} ${LABELS.yes}`, tone: TONES.yes };
  if (yes === 0) return { key: VERDICT_KEYS.no, label: no === 1 ? LABELS.no : `${no} ${LABELS.no}`, tone: TONES.no };
  return { key: VERDICT_KEYS.split, label: `${yes} ${LABELS.yes} · ${no} ${LABELS.no}`, tone: TONES.split };
}

/** One chip per invite that has at least one verdict, keyed by invite token. */
export function verdictChipsOf(votes: readonly VerdictVote[]): ReadonlyMap<string, VerdictChip> {
  const tokens = [...new Set(votes.map((vote) => vote.token))];
  return new Map(
    tokens.map((token) => {
      const own = votes.filter((vote) => vote.token === token);
      const yes = own.filter((vote) => vote.decision === "yes").length;
      return [token, chipOf(yes, own.length - yes)];
    }),
  );
}

/** The Verdict filter's names for the summaries above. */
export const VERDICT_FILTER_LABELS: Readonly<Record<string, string>> = LABELS;
