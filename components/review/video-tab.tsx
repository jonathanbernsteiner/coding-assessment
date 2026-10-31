import type { ChallengeQuestion } from "../../lib/challenges/schema.ts";
import { buildPlaylist, everyQuestion, playableIndexes } from "../../lib/review/playlist.ts";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import { joinAtSentenceEnds } from "../../lib/transcription/sentences.ts";
import { transcriptNote } from "./answer-text.ts";
import { VIDEO_TEXT as TEXT } from "./texts.ts";
import { WalkthroughPlayer } from "./video-player.tsx";
import "./video.css";


interface VideoTabProps {
  readonly reviewId: string;
  readonly record: TranscriptRecord | null;
  readonly walkthroughDone: boolean;
  /** The invite's challenge's questions, in order. */
  readonly questions: readonly ChallengeQuestion[];
  /** How many questions the candidate started an answer to (lib/review/overview-stats.ts walkthroughAnswers). */
  readonly answered: number;
}

/** The walkthrough as one player over every answer's clip, the question card under it, and the transcript beside it. */
export function VideoTab({ reviewId, record, walkthroughDone, questions, answered }: VideoTabProps) {
  if (!walkthroughDone) return <p className="video-note">{TEXT.notFinished}</p>;
  const isUnanswered = answered === 0;
  if (record === null || record.questions.length === 0) return <p className="video-note">{record?.status === "failed" ? TEXT.cutFailed : isUnanswered ? TEXT.noAnswers : TEXT.cutting}</p>;
  const playlist = buildPlaylist({
    reviewId,
    answers: everyQuestion(record.questions, questions.length).map((answer) => ({ ...answer, segments: [...joinAtSentenceEnds(answer.segments)] })),
    questions,
    noteOf: (answer) => transcriptNote(answer, record),
  });
  // Cut, nothing to play: no answer at all is said as such; answers whose video is gone are the player's "No video was stored".
  if (isUnanswered && playableIndexes(playlist).length === 0) return <p className="video-note">{TEXT.noAnswers}</p>;
  return <WalkthroughPlayer playlist={playlist} />;
}
