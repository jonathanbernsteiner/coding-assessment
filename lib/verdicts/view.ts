/** The verdicts as the review page lists them. Pure. */
import type { Actor } from "../history/actor.ts";
import { formatSubmitted } from "../walkthrough/submitted.ts";
import { canEdit } from "./rules.ts";
import { VERDICT_LABELS, type Verdict, type VerdictDecision } from "./schema.ts";

export interface VerdictView {
  readonly reviewerId: string;
  readonly name: string;
  readonly decision: VerdictDecision;
  readonly label: string;
  readonly note: string;
  /** When it was given or last changed: "Oct 23, 2026 at 2:45 PM PDT". */
  readonly when: string;
  readonly isEdited: boolean;
  /** The logged in reviewer's own: the one they can change. */
  readonly isMine: boolean;
}

export function verdictViews(verdicts: readonly Verdict[], reviewer: Actor | null): readonly VerdictView[] {
  return verdicts.map((verdict) => ({
    reviewerId: verdict.reviewer.id,
    name: verdict.reviewer.name,
    decision: verdict.decision,
    label: VERDICT_LABELS[verdict.decision],
    note: verdict.note,
    when: formatSubmitted(new Date(verdict.updatedAt)),
    isEdited: verdict.updatedAt !== verdict.createdAt,
    isMine: reviewer !== null && canEdit(verdict, reviewer),
  }));
}
