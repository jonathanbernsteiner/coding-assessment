/** Candidate details, the board's side panel: who, where they stand, deadline and extensions, verdicts, history. Pure. */
import { formatSubmitted } from "../walkthrough/submitted.ts";
import type { CandidateCard, VerdictChip } from "./board.ts";

/** One line of the candidate history, as the history module writes it. */
export interface HistoryLine {
  readonly key: string;
  readonly type: string;
  /** "Oct 23, 2026 at 2:45 PM PDT" */
  readonly when: string;
  readonly title: string;
  readonly detail: string | null;
  /** The team member who did it; null for the candidate and the system. */
  readonly by: string | null;
}

/** What the panel reads of one reviewer's verdict. */
export interface VerdictRecord {
  readonly reviewer: { readonly name: string };
  readonly decision: "yes" | "no";
  readonly note: string;
  readonly updatedAt: string;
}

export interface DetailsFact {
  readonly label: string;
  readonly value: string;
}

export interface VerdictLine {
  readonly reviewer: string;
  readonly decision: VerdictChip;
  readonly note: string | null;
  readonly when: string;
}

export interface CandidateDetails {
  readonly reviewId: string;
  readonly token: string;
  readonly name: string;
  readonly email: string;
  readonly status: CandidateCard["status"];
  readonly verdict: VerdictChip | null;
  readonly facts: readonly DetailsFact[];
  /** Every deadline extension with its reason, oldest first. */
  readonly extensions: readonly HistoryLine[];
  readonly verdicts: readonly VerdictLine[];
  /** Everything that happened, newest first. */
  readonly history: readonly HistoryLine[];
  readonly reviewHref: string | null;
  /** The candidate's link, while it can still be copied (Invited, In progress). */
  readonly link: string | null;
  readonly emailPreviewHref: string;
}

const NOT_YET = "—";
const DECISIONS: Readonly<Record<VerdictRecord["decision"], VerdictChip>> = {
  yes: { key: "yes", label: "Yes", tone: "success" },
  no: { key: "no", label: "No", tone: "danger" },
};

const withBy = (text: string, by: string | null | undefined) => (by === null || by === undefined ? text : `${text} by ${by}`);

/** The current extension when the history has none logged (invites from before the history). */
function currentExtension(card: CandidateCard): string {
  return card.extension === null ? NOT_YET : `+${card.extension.days}d: ${card.extension.reason}`;
}

function factsOf(card: CandidateCard, role: string, history: readonly HistoryLine[], hasExtensions: boolean): readonly DetailsFact[] {
  const invited = history.find((line) => line.type === "invited");
  return [
    { label: "Challenge", value: card.assessment },
    { label: "Role", value: role },
    { label: "Invited", value: withBy(card.invitedAt, invited?.by) },
    { label: "Invitation email", value: card.emailedAt === null ? "Not sent" : `Sent ${card.emailedAt}` },
    { label: "Deadline", value: card.deadline },
    ...(hasExtensions ? [] : [{ label: "Extension", value: currentExtension(card) }]),
    { label: "Started", value: card.startedAt ?? NOT_YET },
    { label: "Submitted", value: card.submittedAt ?? NOT_YET },
  ];
}

const verdictLineOf = (verdict: VerdictRecord): VerdictLine => ({
  reviewer: verdict.reviewer.name,
  decision: DECISIONS[verdict.decision],
  note: verdict.note === "" ? null : verdict.note,
  when: formatSubmitted(new Date(verdict.updatedAt)),
});

/** `history` oldest first, as the history module returns it. */
export function candidateDetailsOf(card: CandidateCard, role: string, history: readonly HistoryLine[], verdicts: readonly VerdictRecord[]): CandidateDetails {
  const extensions = history.filter((line) => line.type === "deadline_extended");
  return {
    reviewId: card.reviewId,
    token: card.token,
    name: card.name,
    email: card.email,
    status: card.status,
    verdict: card.verdict,
    facts: factsOf(card, role, history, extensions.length > 0),
    extensions,
    verdicts: verdicts.map(verdictLineOf),
    history: history.toReversed(),
    reviewHref: card.reviewHref,
    link: card.menu.copy ? card.link : null,
    emailPreviewHref: card.emailPreviewHref,
  };
}
