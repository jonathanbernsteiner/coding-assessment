/** What the review page says about one video answer. Pure: shared by the server tab and the client player. */
import { spokenText } from "../../lib/review/answer-words.ts";
import type { TranscriptRecord } from "../../lib/transcription/record.ts";
import type { QuestionTranscript } from "../../lib/transcription/types.ts";
import { VIDEO_TEXT } from "./texts.ts";

/** Shown instead of the cutting error: reviewers cannot act on ffmpeg output; the server log keeps it. */
export const NO_VIDEO_NOTE = VIDEO_TEXT.noVideo;

/**
 * The line shown instead of the candidate's words, or null when there are words to show. Silent
 * answers (near silence by the level check, or only what Whisper writes for silence) and
 * transcribed answers without text both say that no answer was recorded; a recording without any
 * microphone says that instead, never as if the candidate had been heard saying nothing.
 */
export function transcriptNote(answer: QuestionTranscript, record: Pick<TranscriptRecord, "status">): string | null {
  switch (answer.status) {
    case "not_answered":
      return VIDEO_TEXT.neverReached;
    case "silent":
      return VIDEO_TEXT.noAnswer;
    case "no_microphone":
      return VIDEO_TEXT.noMicrophone;
    case "failed":
      return NO_VIDEO_NOTE;
    case "pending":
      return record.status === "failed" ? VIDEO_TEXT.transcriptionFailed : VIDEO_TEXT.transcribing;
    case "transcribed":
      return spokenText(answer) === "" ? VIDEO_TEXT.noAnswer : null;
  }
}
