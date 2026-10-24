/**
 * The "A:" line of each answer on the review page: two or three sentences on what the candidate
 * said, written once after transcription and stored with the transcript, never recomputed. When no
 * summary could be made (no key, a failed call), the page falls back to the transcript's first sentences.
 */
import type OpenAI from "openai";
import { logError } from "../log.ts";
import type { ChallengeQuestion } from "../challenges/schema.ts";
import type { QuestionTranscript } from "./types.ts";

export { fallbackSummary, summaryOf } from "../review/answer-summary.ts";

export interface SummaryInput {
  /** The question the candidate answered. */
  readonly question: string;
  /** The answer's transcript, as one text. */
  readonly transcript: string;
  /** The challenge's transcriptionHint: what the answers are about and the terms in them. */
  readonly hint: string;
}

/** The seam to the model that summarises; tests pass a fake. */
export interface Summarizer {
  readonly modelId: string;
  /** Two or three sentences in plain English. Throws when the model cannot be reached. */
  summarize(input: SummaryInput): Promise<string>;
}

const MAX_SUMMARY_TOKENS = 160;
const SUMMARY_TEMPERATURE = 0.2;

const INSTRUCTIONS =
  "You summarise a candidate's spoken answer in a hiring take-home review. Write two or three plain sentences in English on what the candidate said and decided, in the third person (\"The candidate ...\"). No judgement, no headings, no bullet points, nothing the transcript does not say.";

function prompt(input: SummaryInput): string {
  return `Context and terms: ${input.hint}\n\nQuestion: ${input.question}\n\nTranscript of the answer:\n${input.transcript}`;
}

/** `client` is called per request, so a missing key fails one summary, not the server start. */
export function createOpenAiSummarizer(client: () => OpenAI, modelId: string): Summarizer {
  return {
    modelId,
    async summarize(input) {
      const result = await client().chat.completions.create({
        model: modelId,
        temperature: SUMMARY_TEMPERATURE,
        max_tokens: MAX_SUMMARY_TOKENS,
        messages: [
          { role: "system", content: INSTRUCTIONS },
          { role: "user", content: prompt(input) },
        ],
      });
      const text = result.choices[0]?.message.content?.trim() ?? "";
      if (text === "") throw new Error("The summary came back empty");
      return text;
    },
  };
}

async function summarizeOne(summarizer: Summarizer, answer: QuestionTranscript, question: ChallengeQuestion | undefined, hint: string): Promise<QuestionTranscript> {
  if (answer.status !== "transcribed" || answer.summary !== null || answer.text.trim() === "") return answer;
  try {
    const summary = await summarizer.summarize({ question: question?.text ?? "", transcript: answer.text, hint });
    return { ...answer, summary };
  } catch (error: unknown) {
    // No summary is no failure of the run: the page shows the transcript's first sentences instead.
    logError(`Summarise the answer to question ${answer.question}`, error);
    return answer;
  }
}

/**
 * Gives every transcribed answer without a summary one, all at once. An answer whose call fails
 * keeps null; the others still get theirs. Never throws.
 */
export async function summarizeAnswers(
  summarizer: Summarizer,
  answers: readonly QuestionTranscript[],
  questions: readonly ChallengeQuestion[],
  hint: string,
): Promise<readonly QuestionTranscript[]> {
  return Promise.all(answers.map((answer) => summarizeOne(summarizer, answer, questions[answer.question - 1], hint)));
}
