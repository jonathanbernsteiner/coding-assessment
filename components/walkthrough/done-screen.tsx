import { dashboardPath } from "../../lib/dashboard/cards.ts";
import { feedbackHref } from "../../lib/walkthrough/submitted.ts";

/** The done screen. */
export const DONE_TEXT = {
  title: "All done",
  text: "We have your code and your recording. The hiring team takes it from here.",
  feedback: "Share feedback",
  dashboard: "Back to dashboard",
} as const;

function GreenCheck() {
  return (
    <svg className="done-check" viewBox="0 0 48 48" role="img" aria-label="Submitted">
      <circle cx="24" cy="24" r="24" fill="currentColor" />
      <path d="M14 25l7 7 13-15" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface DoneScreenProps {
  readonly token: string;
  readonly challengeTitle: string;
  /** Where Share feedback writes to (Settings > Organisation, Candidate contact). */
  readonly contact: string;
}

/** After Finish recording: green check, thanks, feedback, and back to the candidate's dashboard. */
export function DoneScreen({ token, challengeTitle, contact }: DoneScreenProps) {
  return (
    <section className="card done-card">
      <GreenCheck />
      <h2>{DONE_TEXT.title}</h2>
      <p className="muted">{DONE_TEXT.text}</p>
      <div className="button-row done-actions">
        <a className="button" href={feedbackHref(challengeTitle, contact)}>{DONE_TEXT.feedback}</a>
        <a className="button primary" href={dashboardPath(token)}>{DONE_TEXT.dashboard}</a>
      </div>
    </section>
  );
}
