import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { feedbackHref, formatSubmitted } from "../../lib/walkthrough/submitted.ts";
import { DONE_TEXT } from "./done-screen.tsx";

interface SubmittedCardProps {
  readonly token: string;
  readonly challengeTitle: string;
  readonly submittedAt: Date;
  /** Where Share feedback writes to (Settings > Organisation, Candidate contact). */
  readonly contact: string;
}

export function SubmittedCard({ token, challengeTitle, submittedAt, contact }: SubmittedCardProps) {
  return (
    <section className="card">
      <p className="status">Submitted {formatSubmitted(submittedAt)}</p>
      <div className="button-row">
        <a className="button" href={feedbackHref(challengeTitle, contact)}>{DONE_TEXT.feedback}</a>
        <a className="button" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
