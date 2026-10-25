import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { formatDateAtTime } from "../../lib/format/dates.ts";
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

export function SubmittedCard({ token, challengeTitle, submittedAt, contact }: SubmittedCardProps) {
  return (
    <section className="card">
      <p className="submitted-line">
        <CheckIcon />
        <span>Submitted {formatDateAtTime(submittedAt)}</span>
      </p>
      <div className="button-row">
        <a className="button" href={feedbackHref(challengeTitle, contact)}>{DONE_TEXT.feedback}</a>
        <a className="button primary" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
