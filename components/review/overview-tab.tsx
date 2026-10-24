import Link from "next/link";
import type { ChallengeQuestion } from "../../lib/challenges/schema.ts";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { MarkdownView } from "../markdown-view.tsx";
import { answerMeta } from "./video-tab.tsx";

interface OverviewTabProps {
  readonly reviewId: string;
  readonly notes: string | null;
  readonly record: TranscriptRecord | null;
  /** The invite's challenge's questions, for each answer's allowed time. */
  readonly questions: readonly ChallengeQuestion[];
}

function Notes({ notes }: { readonly notes: string | null }) {
  if (notes === null || notes.trim() === "") return <p className="muted">The candidate submitted no NOTES.md.</p>;
  return <MarkdownView text={notes} />;
}

/** NOTES.md first, then a line per video answer leading to its clip. */
export function OverviewTab({ reviewId, notes, record, questions }: OverviewTabProps) {
  return (
    <div className="overview">
      <section className="card">
        <p className="panel-label">NOTES.md</p>
        <Notes notes={notes} />
      </section>
      {record === null || record.questions.length === 0 ? null : (
        <section className="card">
          <p className="panel-label">Video answers</p>
          <ol className="answer-index">
            {record.questions.map((answer) => (
              <li key={answer.question}>
                <Link href={`/r/${reviewId}?tab=video#q${answer.question}`}>Question {answer.question}</Link>
                <span className="muted"> {answerMeta(answer, questions[answer.question - 1])}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
