/**
 * Pure sequencing rules of a walkthrough on the server: which event may follow which.
 * Every event is idempotent, so the browser can safely resend one after a network error.
 * `questions` holds one entry per time a question was on screen; Previous adds entries for a
 * question already answered, always in the same take, so all of its answer stays in one video.
 */
import { type AskedQuestion, MAX_VISITS, type QuestionEvent, type Walkthrough, type WalkthroughEvent, type WalkthroughProgress } from "./schema.ts";

export type ApplyResult =
  | { readonly ok: true; readonly walkthrough: Walkthrough; readonly changed: boolean }
  | { readonly ok: false; readonly reason: string };

type StartTake = Extract<WalkthroughEvent, { type: "start_take" }>;
type QuestionEnded = Extract<WalkthroughEvent, { type: "question_ended" }>;

const unchanged = (walkthrough: Walkthrough): ApplyResult => ({ ok: true, walkthrough, changed: false });
const changed = (walkthrough: Walkthrough): ApplyResult => ({ ok: true, walkthrough, changed: true });
const rejected = (reason: string): ApplyResult => ({ ok: false, reason });
const label = (index: number) => `Question ${index + 1}`;

const isAnswered = (visit: AskedQuestion) => visit.answerStartedAtMs !== null;
const isOpen = (visit: AskedQuestion) => visit.endReason === null;

/** Questions whose answer started at some point. Always the first n questions: Next needs an answer. */
function answeredCount(walkthrough: Walkthrough | null): number {
  if (walkthrough === null) return 0;
  return new Set(walkthrough.questions.filter(isAnswered).map((visit) => visit.index)).size;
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
function settleOpenVisits(visits: readonly AskedQuestion[]): AskedQuestion[] {
  return visits
    .filter((visit) => !isOpen(visit) || isAnswered(visit))
    .map((visit) => (isOpen(visit) ? { ...visit, endReason: "interrupted" as const } : visit));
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

/** The take after the last one here and after every archived recording's takes, so no two takes share a folder. */
const nextTakeNumber = (base: Walkthrough, firstTake: number) => Math.max(firstTake - 1, ...base.takes.map((take) => take.number)) + 1;

function startTake(walkthrough: Walkthrough | null, event: StartTake, now: Date, firstTake: number): ApplyResult {
  if (walkthrough?.status === "submitted") return rejected("The walkthrough is already submitted");
  if (walkthrough !== null && walkthrough.takes.at(-1)?.clientId === event.clientId) return unchanged(walkthrough);
  const base = walkthrough ?? freshWalkthrough(now);
  const take = { number: nextTakeNumber(base, firstTake), clientId: event.clientId, startedAt: now.toISOString(), mimeTypes: event.mimeTypes };
  return changed({ ...base, takes: [...base.takes, take], questions: settleOpenVisits(base.questions) });
}

/** The latest offset already recorded in a take: events must not go back in time. */
function lastOffset(visits: readonly AskedQuestion[], take: number): number {
  const offsets = visits
    .filter((visit) => visit.take === take)
    .flatMap((visit) => [visit.shownAtMs, visit.answerStartedAtMs ?? 0, visit.endedAtMs ?? 0]);
  return Math.max(0, ...offsets);
}

/** Every event after question_shown is about the question on screen: the last entry. */
function onScreen(walkthrough: Walkthrough, event: QuestionEvent): AskedQuestion | null {
  const last = walkthrough.questions.at(-1);
  return last !== undefined && last.index === event.index && last.take === event.take ? last : null;
}

function replaceOnScreen(walkthrough: Walkthrough, next: AskedQuestion): Walkthrough {
  return { ...walkthrough, questions: [...walkthrough.questions.slice(0, -1), next] };
}

/** The next unanswered question, or one answered earlier in this take (Previous). Null when allowed. */
function whyNotShown(walkthrough: Walkthrough, event: QuestionEvent, questionCount: number): string | null {
  const answered = answeredCount(walkthrough);
  if (event.index >= questionCount) return `${label(event.index)} does not exist`;
  if (event.index > answered) return `${label(event.index)} is not the next question`;
  const isBackInThisTake = walkthrough.questions.some((visit) => visit.index === event.index && visit.take === event.take);
  if (event.index < answered && !isBackInThisTake) return `${label(event.index)} was answered before take ${event.take}`;
  if (event.atMs < lastOffset(walkthrough.questions, event.take)) return "Event offset goes back in time";
  if (walkthrough.questions.length >= MAX_VISITS) return `More than ${MAX_VISITS} question changes`;
  return null;
}

function showQuestion(walkthrough: Walkthrough, event: QuestionEvent, questionCount: number): ApplyResult {
  if (onScreen(walkthrough, event)?.shownAtMs === event.atMs) return unchanged(walkthrough);
  const last = walkthrough.questions.at(-1);
  if (last !== undefined && isOpen(last)) return rejected(`${label(last.index)} is still open`);
  const reason = whyNotShown(walkthrough, event, questionCount);
  if (reason !== null) return rejected(reason);
  const shown: AskedQuestion = {
    index: event.index,
    take: event.take,
    shownAtMs: event.atMs,
    answerStartedAtMs: null,
    endedAtMs: null,
    endReason: null,
  };
  return changed({ ...walkthrough, questions: [...walkthrough.questions, shown] });
}

function startAnswer(walkthrough: Walkthrough, event: QuestionEvent): ApplyResult {
  const visit = onScreen(walkthrough, event);
  if (visit === null) return rejected(`${label(event.index)} is not on screen in take ${event.take}`);
  if (visit.answerStartedAtMs === event.atMs) return unchanged(walkthrough);
  if (visit.answerStartedAtMs !== null) return rejected(`${label(event.index)} is already being answered`);
  if (!isOpen(visit)) return rejected(`${label(event.index)} has already ended`);
  if (event.atMs < visit.shownAtMs) return rejected("Event offset goes back in time");
  return changed(replaceOnScreen(walkthrough, { ...visit, answerStartedAtMs: event.atMs }));
}

/** Next and time up need an answer; Previous may leave a question that was only being read. */
function endQuestion(walkthrough: Walkthrough, event: QuestionEnded): ApplyResult {
  const visit = onScreen(walkthrough, event);
  if (visit === null) return rejected(`${label(event.index)} is not on screen in take ${event.take}`);
  if (visit.endedAtMs === event.atMs && visit.endReason === event.reason) return unchanged(walkthrough);
  if (!isOpen(visit)) return rejected(`${label(event.index)} has already ended`);
  if (event.reason !== "previous" && !isAnswered(visit)) return rejected(`${label(event.index)} has no answer yet`);
  if (event.atMs < (visit.answerStartedAtMs ?? visit.shownAtMs)) return rejected("Event offset goes back in time");
  return changed(replaceOnScreen(walkthrough, { ...visit, endedAtMs: event.atMs, endReason: event.reason }));
}

function complete(walkthrough: Walkthrough, now: Date, questionCount: number): ApplyResult {
  if (walkthrough.status === "submitted") return unchanged(walkthrough);
  const answered = answeredCount(walkthrough);
  if (answered < questionCount) return rejected(`Only ${answered} of ${questionCount} questions are answered`);
  return changed({
    ...walkthrough,
    status: "submitted",
    submittedAt: now.toISOString(),
    questions: settleOpenVisits(walkthrough.questions),
  });
}

function applyQuestionEvent(walkthrough: Walkthrough, event: QuestionEvent, questionCount: number): ApplyResult {
  if (walkthrough.status !== "recording") return rejected("The walkthrough is already submitted");
  if (event.take !== currentTake(walkthrough)) return rejected(`Take ${event.take} is not the current take`);
  switch (event.type) {
    case "question_shown":
      return showQuestion(walkthrough, event, questionCount);
    case "answer_started":
      return startAnswer(walkthrough, event);
    case "question_ended":
      return endQuestion(walkthrough, event);
  }
}

/**
 * Applies one event from the record page of a challenge with `questionCount` questions. Never changes
 * its input. `firstTake` is the lowest take number a new recording may use: after a re-record, one past
 * the archived takes (their chunks keep their folders).
 */
export function applyEvent(walkthrough: Walkthrough | null, event: WalkthroughEvent, now: Date, questionCount: number, firstTake: number = 1): ApplyResult {
  if (event.type === "start_take") return startTake(walkthrough, event, now, firstTake);
  if (walkthrough === null) return rejected("No recording has started");
  if (event.type === "complete") return complete(walkthrough, now, questionCount);
  return applyQuestionEvent(walkthrough, event, questionCount);
}

/** The first take number a fresh recording may use after these archived ones. */
export function firstTakeAfter(archive: readonly { readonly walkthrough: Pick<Walkthrough, "takes"> }[]): number {
  return Math.max(0, ...archive.flatMap((entry) => entry.walkthrough.takes.map((take) => take.number))) + 1;
}
