import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { FEEDBACK_HREF, formatSubmitted } from "../../lib/walkthrough/submitted.ts";
import { DONE_TEXT } from "./done-screen.tsx";

interface SubmittedCardProps {
  readonly token: string;
  readonly submittedAt: Date;
}

export function SubmittedCard({ token, submittedAt }: SubmittedCardProps) {
  return (
    <section className="card">
      <p className="status">Submitted {formatSubmitted(submittedAt)}</p>
      <div className="button-row">
        <a className="button" href={FEEDBACK_HREF}>{DONE_TEXT.feedback}</a>
        <a className="button" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
