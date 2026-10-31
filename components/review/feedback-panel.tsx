import type { NoteView } from "../../lib/verdicts/view.ts";
import { ReviewDecisionSelect } from "../decisions/decision-select.tsx";
import { NoteBox } from "./note-box.tsx";
import { NoteList } from "./note-list.tsx";
import { NOTE_TEXT, REVIEW_TEXT } from "./texts.ts";

interface FeedbackPanelProps {
  readonly reviewId: string;
  readonly name: string;
  /** Every reviewer's note, newest first (lib/verdicts/view.ts). */
  readonly notes: readonly NoteView[];
  /** The signed in reviewer, for their avatar; null without a login (the page asks for one first). */
  readonly me: { readonly name: string; readonly initials: string } | null;
  /** Notes are written on submitted assessments only. */
  readonly canWrite: boolean;
  /** False on a test run: it is not part of the pipeline, so it takes no decision (notes are fine). */
  readonly canDecide?: boolean;
  /** False before the submit: the server takes no decision yet, so the section says so instead of a live dropdown. */
  readonly isSubmitted?: boolean;
}

function DecisionSection({ reviewId, name, isSubmitted }: { readonly reviewId: string; readonly name: string; readonly isSubmitted: boolean }) {
  return (
    <section className="review-panel-section" aria-label={REVIEW_TEXT.decision}>
      <h3>{REVIEW_TEXT.decision}</h3>
      {isSubmitted ? <ReviewDecisionSelect reviewId={reviewId} name={name} place="feedback" className="decision-select--panel" /> : <p className="review-note-empty">{REVIEW_TEXT.decisionNotYet}</p>}
    </section>
  );
}

/**
 * The Feedback panel: DECISION with the Decision dropdown, then NOTES:
 * the signed in reviewer's own note with Save, and every other reviewer's note with avatar and time.
 * No Yes / No (cut), no history list (the Timeline tab holds it). Shown once: in the side panel, or in
 * the Feedback tab (the panel steps aside there). The Decision shares its state with the header's.
 */
export function FeedbackPanel({ reviewId, name, notes, me, canWrite, canDecide = true, isSubmitted = true }: FeedbackPanelProps) {
  const own = notes.find((note) => note.isMine) ?? null;
  const others = notes.filter((note) => !note.isMine);
  return (
    <>
      {canDecide ? <DecisionSection reviewId={reviewId} name={name} isSubmitted={isSubmitted} /> : null}
      <section className="review-panel-section" aria-label={NOTE_TEXT.notes}>
        <h3>{NOTE_TEXT.notes}</h3>
        {canWrite && me !== null ? <NoteBox reviewId={reviewId} own={own} me={me} /> : <p className="review-note-empty">{NOTE_TEXT.notSubmitted}</p>}
        <NoteList notes={others} />
      </section>
    </>
  );
}
