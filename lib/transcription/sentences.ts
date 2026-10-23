/**
 * whisper-1 sometimes returns one segment for a long stretch of speech. The review page wants a
 * clickable time per sentence, so segments are split at sentence ends and each sentence is timed
 * by the word timestamps inside it. Pure.
 */
import type { TranscriptSegment } from "./types.ts";

export interface TimedWord {
  readonly word: string;
  readonly start: number;
  readonly end: number;
}

const SENTENCE_BREAK = /(?<=[.!?])\s+/u;
/** Word times can sit a hair outside their segment's bounds. */
const BOUNDS_SLACK_SECONDS = 0.05;

/** Letters and digits only: words and sentence text then line up whatever the punctuation. */
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Running offsets: [0, a, a+b, ...] for lengths [a, b, ...]. */
function offsets(lengths: readonly number[]): readonly number[] {
  return lengths.reduce<readonly number[]>((starts, length) => [...starts, (starts.at(-1) ?? 0) + length], [0]).slice(0, -1);
}

function splitSegment(segment: TranscriptSegment, words: readonly TimedWord[]): readonly TranscriptSegment[] {
  const sentences = segment.text.trim().split(SENTENCE_BREAK).filter((sentence) => sentence !== "");
  if (sentences.length <= 1 || words.length === 0) return [segment];
  const wordOffsets = offsets(words.map((word) => normalize(word.word).length));
  const sentenceOffsets = offsets(sentences.map((sentence) => normalize(sentence).length));
  /** When the word holding this character offset starts; never earlier than the segment. */
  const timeAt = (offset: number) => {
    const index = wordOffsets.findLastIndex((start) => start <= offset);
    return Math.max(segment.startSeconds, words[Math.max(0, index)]?.start ?? segment.startSeconds);
  };
  const starts = sentenceOffsets.map((offset, index) => (index === 0 ? segment.startSeconds : timeAt(offset)));
  return sentences.map((text, index) => ({
    text,
    startSeconds: starts[index] ?? segment.startSeconds,
    endSeconds: starts[index + 1] ?? segment.endSeconds,
  }));
}

/** One segment per sentence, timed by the words; segments without words stay as they are. */
export function sentenceSegments(segments: readonly TranscriptSegment[], words: readonly TimedWord[]): readonly TranscriptSegment[] {
  return segments.flatMap((segment) =>
    splitSegment(
      segment,
      words.filter((word) => word.start >= segment.startSeconds - BOUNDS_SLACK_SECONDS && word.end <= segment.endSeconds + BOUNDS_SLACK_SECONDS),
    ),
  );
}
