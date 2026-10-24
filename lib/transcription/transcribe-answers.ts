import type { MediaStore } from "../storage/media-store.ts";
import { isSilenceHallucination } from "./hallucinations.ts";
import type { Transcriber } from "./transcriber.ts";
import type { QuestionTranscript } from "./types.ts";

/** An answer's audio clip vanished between cutting and transcribing. */
export class AudioClipMissingError extends Error {
  name = "AudioClipMissingError";
}

async function transcribeOne(transcriber: Transcriber, media: MediaStore, answer: QuestionTranscript, hint: string): Promise<QuestionTranscript> {
  const { audio } = answer.clips;
  if (answer.status !== "pending" || audio === null) return answer;
  const bytes = await media.read(audio.key);
  if (bytes === null) throw new AudioClipMissingError(`The audio of question ${answer.question} is missing. Transcribe again.`);
  const result = await transcriber.transcribe(bytes, audio.key.split("/").at(-1) ?? "answer.mp3", answer.durationSeconds ?? 0, hint);
  const text = result.text.trim();
  // Whisper's "Thank you for watching!" on noise that got past the speech check is no answer either.
  if (text === "" || isSilenceHallucination(text)) return { ...answer, status: "silent" };
  return { ...answer, status: "transcribed", text, segments: [...result.segments] };
}

/**
 * Transcribes every answer that has speech, all at once, with the challenge's `hint`; one that
 * comes back empty or as a known silence phrase only is silent. Provider errors stop the whole run
 * (they hit every answer alike); the clips stay, so the videos play anyway.
 */
export async function transcribeAnswers(
  transcriber: Transcriber,
  media: MediaStore,
  answers: readonly QuestionTranscript[],
  hint: string,
): Promise<readonly QuestionTranscript[]> {
  return Promise.all(answers.map((answer) => transcribeOne(transcriber, media, answer, hint)));
}
