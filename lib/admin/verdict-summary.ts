/** The reviewers' verdicts on a submission, summed up for a card chip and the Verdict filter. Pure. */
import type { VerdictChip } from "./board.ts";

/** What the summary reads of a stored verdict (lib/verdicts/schema.ts: a Verdict fits as it is). */
export interface VerdictVote {
  readonly token: string;
  readonly decision?: "yes" | "no";
  /** Who gave it: a lone verdict names them, "Yes · Max". */
  readonly reviewer?: { readonly name: string };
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

/** "Yes · Max" for a lone named verdict, else the counts. */
function summaryOf(own: readonly VerdictVote[]): VerdictChip {
  const yes = own.filter((vote) => vote.decision === "yes").length;
  const chip = chipOf(yes, own.length - yes);
  const [only] = own;
  return own.length === 1 && only?.reviewer !== undefined ? { ...chip, label: `${chip.label} · ${only.reviewer.name}` } : chip;
}

/** One chip per invite that has at least one verdict, keyed by invite token. */
export function verdictChipsOf(notes: readonly VerdictVote[]): ReadonlyMap<string, VerdictChip> {
  const votes = notes.filter((vote) => vote.decision !== undefined);
  const tokens = [...new Set(votes.map((vote) => vote.token))];
  return new Map(tokens.map((token) => [token, summaryOf(votes.filter((vote) => vote.token === token))]));
}

/** The Verdict filter's names for the summaries above. */
export const VERDICT_FILTER_LABELS: Readonly<Record<string, string>> = LABELS;
