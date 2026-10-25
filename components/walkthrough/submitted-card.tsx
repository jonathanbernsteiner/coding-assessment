import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { feedbackHref, formatSubmitted } from "../../lib/walkthrough/submitted.ts";
import { CheckIcon } from "../icons.tsx";
import { DONE_TEXT } from "./done-screen.tsx";

interface SubmittedCardProps {
  readonly token: string;
  readonly challengeTitle: string;
  readonly submittedAt: Date;
}

export function SubmittedCard({ token, challengeTitle, submittedAt }: SubmittedCardProps) {
  return (
    <section className="card">
      <p className="submitted-line">
        <CheckIcon />
        <span>Submitted {formatSubmitted(submittedAt)}</span>
      </p>
      <div className="button-row">
        <a className="button" href={feedbackHref(challengeTitle)}>{DONE_TEXT.feedback}</a>
        <a className="button primary" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
