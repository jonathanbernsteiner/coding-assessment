import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { formatSubmittedAt } from "../../lib/format/dates.ts";
import { feedbackHref } from "../../lib/walkthrough/submitted.ts";
import { CheckIcon } from "../icons.tsx";
import { DONE_TEXT } from "./done-screen.tsx";

interface SubmittedCardProps {
  readonly token: string;
  readonly challengeTitle: string;
  readonly submittedAt: Date;
  /** Where Share feedback writes to (Settings > Organisation, Candidate contact). */
  readonly contact: string;
}

/**
 * What the candidate page shows once everything is in: "Submitted <date> at <time> PDT", feedback and
 * the dashboard. The line has a green check like the done screen; Back to dashboard is
 * the card's one primary, as there.
 */
export function SubmittedCard({ token, challengeTitle, submittedAt, contact }: SubmittedCardProps) {
  return (
    <section className="card">
      <p className="submitted-line">
        <CheckIcon />
        <span>Submitted {formatSubmittedAt(submittedAt)}</span>
      </p>
      <div className="button-row">
        <a className="button" href={feedbackHref(challengeTitle, contact)}>{DONE_TEXT.feedback}</a>
        <a className="button primary" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
