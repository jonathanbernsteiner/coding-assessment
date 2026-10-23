/**
 * Pure sequencing rules of a walkthrough on the server: which event may follow which.
 * Every event is idempotent, so the browser can safely resend one after a network error.
 */
import { QUESTION_COUNT } from "./questions.ts";
import type { AskedQuestion, QuestionEvent, Walkthrough, WalkthroughEvent, WalkthroughProgress } from "./schema.ts";

export type ApplyResult =
  | { readonly ok: true; readonly walkthrough: Walkthrough; readonly changed: boolean }
  | { readonly ok: false; readonly reason: string };

type StartTake = Extract<WalkthroughEvent, { type: "start_take" }>;
type QuestionEnded = Extract<WalkthroughEvent, { type: "question_ended" }>;

const unchanged = (walkthrough: Walkthrough): ApplyResult => ({ ok: true, walkthrough, changed: false });
const changed = (walkthrough: Walkthrough): ApplyResult => ({ ok: true, walkthrough, changed: true });
const rejected = (reason: string): ApplyResult => ({ ok: false, reason });
const label = (index: number) => `Question ${index + 1}`;

const isAnswered = (question: AskedQuestion) => question.answerStartedAtMs !== null;

function answeredCount(walkthrough: Walkthrough | null): number {
  return walkthrough === null ? 0 : walkthrough.questions.filter(isAnswered).length;
}

export function currentTake(walkthrough: Walkthrough | null): number | null {
  return walkthrough?.takes.at(-1)?.number ?? null;
}

export function progressOf(walkthrough: Walkthrough | null): WalkthroughProgress {
  return {
    status: walkthrough?.status ?? "not_started",
    take: currentTake(walkthrough),
    nextIndex: answeredCount(walkthrough),
  };
}

/**
 * What a reload or crash leaves behind: an answer that had started counts as given and ends
 * where its take's video ends; a question that was only being read is asked again.
 */
function settleOpenQuestions(questions: readonly AskedQuestion[]): AskedQuestion[] {
  return questions
    .filter(isAnswered)
    .map((question) => (question.endReason === null ? { ...question, endReason: "interrupted" as const } : question));
}

function freshWalkthrough(now: Date): Walkthrough {
  return {
    status: "recording",
    recordedAt: now.toISOString(),
    submittedAt: null,
    takes: [],
    questions: [],
    recordingDeletedAt: null,
  };
}

function startTake(walkthrough: Walkthrough | null, event: StartTake, now: Date): ApplyResult {
  if (walkthrough?.status === "submitted") return rejected("The walkthrough is already submitted");
  if (walkthrough !== null && walkthrough.takes.at(-1)?.clientId === event.clientId) return unchanged(walkthrough);
  const base = walkthrough ?? freshWalkthrough(now);
  const take = { number: base.takes.length + 1, clientId: event.clientId, startedAt: now.toISOString(), mimeTypes: event.mimeTypes };
  return changed({ ...base, takes: [...base.takes, take], questions: settleOpenQuestions(base.questions) });
}

/** The latest offset already recorded in a take: events must not go back in time. */
function lastOffset(questions: readonly AskedQuestion[], take: number): number {
  const offsets = questions
    .filter((question) => question.take === take)
    .flatMap((question) => [question.shownAtMs, question.answerStartedAtMs ?? 0, question.endedAtMs ?? 0]);
  return Math.max(0, ...offsets);
}

function replaceQuestion(walkthrough: Walkthrough, next: AskedQuestion): Walkthrough {
  return { ...walkthrough, questions: walkthrough.questions.map((q) => (q.index === next.index ? next : q)) };
}

function showQuestion(walkthrough: Walkthrough, event: QuestionEvent): ApplyResult {
  const { questions } = walkthrough;
  const existing = questions.find((question) => question.index === event.index);
  if (existing?.take === event.take && existing.shownAtMs === event.atMs) return unchanged(walkthrough);
  const open = questions.find((question) => question.endReason === null);
  if (open !== undefined) return rejected(`${label(open.index)} is still open`);
  if (event.index !== questions.length) return rejected(`${label(event.index)} is not the next question`);
  if (event.atMs < lastOffset(questions, event.take)) return rejected("Event offset goes back in time");
  const shown: AskedQuestion = {
    index: event.index,
    take: event.take,
    shownAtMs: event.atMs,
    answerStartedAtMs: null,
    endedAtMs: null,
    endReason: null,
  };
  return changed({ ...walkthrough, questions: [...questions, shown] });
}

function findInTake(walkthrough: Walkthrough, event: QuestionEvent): AskedQuestion | undefined {
  return walkthrough.questions.find((question) => question.index === event.index && question.take === event.take);
}

function startAnswer(walkthrough: Walkthrough, event: QuestionEvent): ApplyResult {
  const question = findInTake(walkthrough, event);
  if (question === undefined) return rejected(`${label(event.index)} was not shown in take ${event.take}`);
  if (question.answerStartedAtMs === event.atMs) return unchanged(walkthrough);
  if (question.answerStartedAtMs !== null) return rejected(`${label(event.index)} is already being answered`);
  if (event.atMs < question.shownAtMs) return rejected("Event offset goes back in time");
  return changed(replaceQuestion(walkthrough, { ...question, answerStartedAtMs: event.atMs }));
}

function endQuestion(walkthrough: Walkthrough, event: QuestionEnded): ApplyResult {
  const question = findInTake(walkthrough, event);
  if (question === undefined) return rejected(`${label(event.index)} was not shown in take ${event.take}`);
  if (question.endedAtMs === event.atMs && question.endReason === event.reason) return unchanged(walkthrough);
  if (question.answerStartedAtMs === null) return rejected(`${label(event.index)} has no answer yet`);
  if (question.endReason !== null) return rejected(`${label(event.index)} has already ended`);
  if (event.atMs < question.answerStartedAtMs) return rejected("Event offset goes back in time");
  return changed(replaceQuestion(walkthrough, { ...question, endedAtMs: event.atMs, endReason: event.reason }));
}

function complete(walkthrough: Walkthrough, now: Date): ApplyResult {
  if (walkthrough.status === "submitted") return unchanged(walkthrough);
  const answered = answeredCount(walkthrough);
  if (answered < QUESTION_COUNT) return rejected(`Only ${answered} of ${QUESTION_COUNT} questions are answered`);
  return changed({
    ...walkthrough,
    status: "submitted",
    submittedAt: now.toISOString(),
    questions: settleOpenQuestions(walkthrough.questions),
  });
}

function applyQuestionEvent(walkthrough: Walkthrough, event: QuestionEvent): ApplyResult {
  if (walkthrough.status !== "recording") return rejected("The walkthrough is already submitted");
  if (event.take !== currentTake(walkthrough)) return rejected(`Take ${event.take} is not the current take`);
  switch (event.type) {
    case "question_shown":
      return showQuestion(walkthrough, event);
    case "answer_started":
      return startAnswer(walkthrough, event);
    case "question_ended":
      return endQuestion(walkthrough, event);
  }
}

/** Applies one event from the record page. Never changes its input. */
export function applyEvent(walkthrough: Walkthrough | null, event: WalkthroughEvent, now: Date): ApplyResult {
  if (event.type === "start_take") return startTake(walkthrough, event, now);
  if (walkthrough === null) return rejected("No recording has started");
  if (event.type === "complete") return complete(walkthrough, now);
  return applyQuestionEvent(walkthrough, event);
}
