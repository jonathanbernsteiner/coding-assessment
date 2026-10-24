/** The "A:" text of an answer when no summary was stored: the transcript's first sentences. Pure, no server imports. */
import type { QuestionTranscript, TranscriptSegment } from "../transcription/types.ts";

const FALLBACK_SENTENCES = 2;
const SENTENCE_BREAK = /(?<=[.!?])\s+/u;

/** The first two sentences of a transcript. */
export function fallbackSummary(segments: readonly TranscriptSegment[], sentences: number = FALLBACK_SENTENCES): string {
  const text = segments
    .map((segment) => segment.text.trim())
    .filter((part) => part !== "")
    .join(" ");
  return text.split(SENTENCE_BREAK).slice(0, sentences).join(" ").trim();
}

/** The summary to show: the stored one, else the transcript's first sentences, else "". */
export function summaryOf(answer: Pick<QuestionTranscript, "summary" | "segments">): string {
  return answer.summary ?? fallbackSummary(answer.segments);
}
