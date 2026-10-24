/** The Library Loans challenge as the tests use it: its settings and its clocks without env overrides. */
import { challengeTiming, NO_OVERRIDES } from "../lib/challenges/clocks.ts";
import { challengeOf } from "../lib/challenges/registry.ts";

export const SAMPLE = challengeOf("library-loans");
export const QUESTIONS = SAMPLE.questions;
export const QUESTION_COUNT = QUESTIONS.length;
export const QUESTION_TEXTS: readonly string[] = QUESTIONS.map((question) => question.text);
export const README = SAMPLE.readme;
/** The SPEC walkthrough clocks: what the app runs with when no env shortens them. */
export const DEFAULT_TIMING = challengeTiming(SAMPLE, NO_OVERRIDES);
