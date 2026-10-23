import Link from "next/link";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { MarkdownView } from "../markdown-view.tsx";
import { answerMeta } from "./video-tab.tsx";

interface OverviewTabProps {
  readonly reviewId: string;
  readonly notes: string | null;
  readonly record: TranscriptRecord | null;
}

function Notes({ notes }: { readonly notes: string | null }) {
  if (notes === null || notes.trim() === "") return <p className="muted">The candidate submitted no NOTES.md.</p>;
  return <MarkdownView text={notes} />;
}

/** NOTES.md first, then a line per video answer leading to its clip. */
export function OverviewTab({ reviewId, notes, record }: OverviewTabProps) {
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
                <span className="muted"> {answerMeta(answer)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
