import Link from "next/link";
import type { ChallengeQuestion } from "../../lib/challenges/schema.ts";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { FileTextIcon, VideoIcon } from "../admin/board/board-icons.tsx";
import { CountPill, DxCard } from "../admin/page-top.tsx";
import { MarkdownView } from "../markdown-view.tsx";
import { REVIEW_TEXT } from "./texts.ts";
import { answerMeta } from "./video-tab.tsx";

interface OverviewTabProps {
  readonly reviewId: string;
  readonly notes: string | null;
  readonly record: TranscriptRecord | null;
  /** The invite's challenge's questions, for each answer's allowed time. */
  readonly questions: readonly ChallengeQuestion[];
}

function Notes({ notes }: { readonly notes: string | null }) {
  if (notes === null || notes.trim() === "") return <p className="dx-muted">{REVIEW_TEXT.noNotes}</p>;
  return <MarkdownView text={notes} />;
}

/** NOTES.md rendered in a card, then a card with a line per video answer leading to its clip. */
export function OverviewTab({ reviewId, notes, record, questions }: OverviewTabProps) {
  const answers = record?.questions ?? [];
  return (
    <div className="overview">
      <DxCard title={REVIEW_TEXT.notes} icon={<FileTextIcon />} label={REVIEW_TEXT.notes} className="review-notes">
        <Notes notes={notes} />
      </DxCard>
      {answers.length === 0 ? null : (
        <DxCard title={REVIEW_TEXT.videoAnswers} icon={<VideoIcon />} badge={<CountPill>{answers.length}</CountPill>} label={REVIEW_TEXT.videoAnswers}>
          <ol className="answer-index">
            {answers.map((answer) => (
              <li key={answer.question}>
                <Link className="dx-link" href={`/r/${reviewId}?tab=video#q${answer.question}`}>{REVIEW_TEXT.question(answer.question)}</Link>
                <span className="dx-muted"> {answerMeta(answer, questions[answer.question - 1])}</span>
              </li>
            ))}
          </ol>
        </DxCard>
      )}
    </div>
  );
}
