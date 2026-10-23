import Link from "next/link";
import type { ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { answerMeta } from "./video-tab.tsx";

interface OverviewTabProps {
  readonly reviewId: string;
  readonly notes: string | null;
  readonly record: TranscriptRecord | null;
}

/** Links and images in candidate notes must not load anything or open in this tab. */
const MARKDOWN_COMPONENTS = {
  a: ({ href, children }: { readonly href?: string; readonly children?: ReactNode }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  img: ({ alt }: { readonly alt?: string }) => <span className="muted">[image: {alt ?? "no description"}]</span>,
};

function Notes({ notes }: { readonly notes: string | null }) {
  if (notes === null || notes.trim() === "") return <p className="muted">The candidate submitted no NOTES.md.</p>;
  // Raw HTML in the notes is dropped, never rendered.
  return (
    <div className="markdown">
      <Markdown remarkPlugins={[remarkGfm]} skipHtml components={MARKDOWN_COMPONENTS}>
        {notes}
      </Markdown>
    </div>
  );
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
