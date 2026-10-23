import { FEEDBACK_HREF, formatSubmitted } from "../../lib/walkthrough/submitted.ts";
import { DONE_TEXT } from "./done-screen.tsx";

/** What the candidate page shows once everything is in: "Submitted <date> at <time> PDT". */
export function SubmittedCard({ submittedAt }: { readonly submittedAt: Date }) {
  return (
    <section className="card">
      <p className="status">Submitted {formatSubmitted(submittedAt)}</p>
      <div className="button-row">
        <a className="button" href={FEEDBACK_HREF}>{DONE_TEXT.feedback}</a>
      </div>
    </section>
  );
}
