/** The Configuration tab's arithmetic: how long the walkthrough records. Pure. */
import { SECOND_MS } from "../invite/timer.ts";
import type { Challenge } from "./schema.ts";

/** Each question's read time plus its answer time. */
export function totalRecordingMs(challenge: Pick<Challenge, "readSeconds" | "questions">): number {
  return challenge.questions.reduce((total, question) => total + (challenge.readSeconds + question.answerSeconds) * SECOND_MS, 0);
}
