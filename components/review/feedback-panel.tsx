import type { DecisionKey } from "../../lib/decisions/schema.ts";
import type { NoteView } from "../../lib/verdicts/view.ts";
import { DecisionSelect } from "../decisions/decision-select.tsx";
import { NoteBox } from "./note-box.tsx";
import { NoteList } from "./note-list.tsx";
import { NOTE_TEXT, REVIEW_TEXT } from "./texts.ts";

interface FeedbackPanelProps {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
  /** Every reviewer's note, newest first (lib/verdicts/view.ts). */
  readonly notes: readonly NoteView[];
  /** The signed in reviewer, for their avatar; null without a login (the page asks for one first). */
  readonly me: { readonly name: string; readonly initials: string } | null;
  /** Notes are written on submitted assessments only. */
  readonly canWrite: boolean;
  /** False on a test run: it is not part of the pipeline, so it takes no decision (notes are fine). */
  readonly canDecide?: boolean;
}

export function FeedbackPanel({ reviewId, name, decision, notes, me, canWrite, canDecide = true }: FeedbackPanelProps) {
  const own = notes.find((note) => note.isMine) ?? null;
  const others = notes.filter((note) => !note.isMine);
  return (
    <>
      {canDecide ? (
        <section className="review-panel-section" aria-label={REVIEW_TEXT.decision}>
          <h3>{REVIEW_TEXT.decision}</h3>
          <DecisionSelect reviewId={reviewId} name={name} decision={decision} className="decision-select--panel" />
        </section>
      ) : null}
      <section className="review-panel-section" aria-label={NOTE_TEXT.notes}>
        <h3>{NOTE_TEXT.notes}</h3>
        {canWrite && me !== null ? <NoteBox reviewId={reviewId} own={own} me={me} /> : <p className="review-note-empty">{NOTE_TEXT.notSubmitted}</p>}
        <NoteList notes={others} />
      </section>
    </>
  );
}
