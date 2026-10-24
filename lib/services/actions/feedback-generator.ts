/** The OpenAI model behind "Generate feedback": one chat call that answers with a strengths and areas of growth JSON. */
import type OpenAI from "openai";
import { z } from "zod";
import { MAX_FEEDBACK_LENGTH } from "../../invite/schema.ts";
import type { FeedbackDraft, FeedbackGenerator, FeedbackInput } from "./feedback.ts";

const MAX_OUTPUT_TOKENS = 700;
const TEMPERATURE = 0.3;
/** Enough of NOTES.md and the transcripts for a draft without blowing the prompt up. */
const MAX_NOTES_CHARS = 6_000;
const MAX_TRANSCRIPT_CHARS = 2_500;

const INSTRUCTIONS =
  'You draft candidate feedback for a hiring team after a coding take-home with a recorded video walkthrough. From the candidate\'s notes and what they said, write two short plain-English paragraphs the team can paste into their own message to the candidate: "strengths" (what they did well, concrete) and "areasOfGrowth" (what to work on, kind and specific). Address the candidate as "you". No headings, no bullet points, nothing the material does not support. Answer as JSON: {"strengths": "...", "areasOfGrowth": "..."}.';

const draftSchema = z.object({ strengths: z.string().trim().min(1).max(MAX_FEEDBACK_LENGTH), areasOfGrowth: z.string().trim().min(1).max(MAX_FEEDBACK_LENGTH) });

export function feedbackPrompt(input: FeedbackInput): string {
  const answers = input.answers.map((answer, index) => `Q${index + 1}: ${answer.question}\nA: ${answer.transcript.slice(0, MAX_TRANSCRIPT_CHARS)}`).join("\n\n");
  return [
    `Candidate: ${input.name}\nAssessment: ${input.challengeTitle}`,
    `NOTES.md:\n${(input.notes ?? "(none)").slice(0, MAX_NOTES_CHARS)}`,
    `Walkthrough answers:\n${answers === "" ? "(no transcripts yet)" : answers}`,
  ].join("\n\n");
}

/** `client` is called per request, so a missing key fails one draft, not the server start. */
export function createOpenAiFeedbackGenerator(client: () => OpenAI, modelId: string): FeedbackGenerator {
  return {
    modelId,
    async generate(input): Promise<FeedbackDraft> {
      const result = await client().chat.completions.create({
        model: modelId,
        temperature: TEMPERATURE,
        max_tokens: MAX_OUTPUT_TOKENS,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: INSTRUCTIONS },
          { role: "user", content: feedbackPrompt(input) },
        ],
      });
      const text = result.choices[0]?.message.content?.trim() ?? "";
      return draftSchema.parse(JSON.parse(text));
    },
  };
}
