import type { MediaStore } from "../storage/media-store.ts";
import type { Transcriber } from "./transcriber.ts";
import type { QuestionTranscript } from "./types.ts";

/** An answer's audio clip vanished between cutting and transcribing. */
export class AudioClipMissingError extends Error {
  name = "AudioClipMissingError";
}

async function transcribeOne(transcriber: Transcriber, media: MediaStore, answer: QuestionTranscript): Promise<QuestionTranscript> {
  const { audio } = answer.clips;
  if (answer.status !== "pending" || audio === null) return answer;
  const bytes = await media.read(audio.key);
  if (bytes === null) throw new AudioClipMissingError(`The audio of question ${answer.question} is missing. Transcribe again.`);
  const result = await transcriber.transcribe(bytes, audio.key.split("/").at(-1) ?? "answer.mp3", answer.durationSeconds ?? 0);
  const text = result.text.trim();
  return text === "" ? { ...answer, status: "silent" } : { ...answer, status: "transcribed", text, segments: [...result.segments] };
}

/**
 * Transcribes every answer that has speech, all at once. Provider errors stop the whole run
 * (they hit every answer alike); the clips stay, so the videos play anyway.
 */
export async function transcribeAnswers(transcriber: Transcriber, media: MediaStore, answers: readonly QuestionTranscript[]): Promise<readonly QuestionTranscript[]> {
  return Promise.all(answers.map((answer) => transcribeOne(transcriber, media, answer)));
}
