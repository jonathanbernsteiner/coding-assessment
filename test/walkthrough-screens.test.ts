/** The record page's question panel, share modal, recording clock and the done screens. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DoneScreen } from "../components/walkthrough/done-screen.tsx";
import { FileContent } from "../components/walkthrough/file-content.tsx";
import { FileViewer } from "../components/walkthrough/file-viewer.tsx";
import { MoveOnConfirm } from "../components/walkthrough/move-on-confirm.tsx";
import { QuestionPanel } from "../components/walkthrough/question-panel.tsx";
import { RecordingClock } from "../components/walkthrough/recording-clock.tsx";
import { ShareScreenModal } from "../components/walkthrough/share-screen-modal.tsx";
import { SubmittedCard } from "../components/walkthrough/submitted-card.tsx";
import { advance, moveOn, type Run, startRun } from "../lib/walkthrough/sequence.ts";
import { formatDateAtTime, formatSubmittedAt } from "../lib/format/dates.ts";
import { formatElapsed, shortestAnswerMs } from "../lib/walkthrough/timing.ts";
import { QUESTION_COUNT, QUESTION_TEXTS, README, SAMPLE } from "./challenge.ts";
import { TIMING } from "./walkthrough-helpers.ts";

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const noop = () => {};
const actions = { onNext: noop, onPrevious: noop, onStartAnswering: noop };
const panel = (run: Run, clockMs: number) => renderToStaticMarkup(createElement(QuestionPanel, { run, clockMs, timing: TIMING, questions: QUESTION_TEXTS, ...actions }));
const buttons = (html: string) =>
  [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map((match) => `${textOf(match[2] ?? "")}${/disabled/.test(match[1] ?? "") ? " (disabled)" : ""}`);
/** Each question is read, answered for 5 ms, then left with Next. */
const STEP_MS = TIMING.readMs + 5;

/** Question `index` (0 based) in its answer phase, reached by moving on early from every one before. */
function answeringAt(index: number): Run {
  const steps = Array.from({ length: index }, (_, at) => at * STEP_MS);
  const run = steps.reduce<Run>((current, shownAtMs) => moveOn(advance(current, shownAtMs + TIMING.readMs, TIMING).run, shownAtMs + STEP_MS, TIMING).run, startRun(0, 0, TIMING).run);
  return advance(run, index * STEP_MS + TIMING.readMs, TIMING).run;
}

describe("the QUESTIONS panel", () => {
  it("reads first: the reading line, Previous and Start answering", () => {
    const html = panel(startRun(0, 0, TIMING).run, 0);
    expect(textOf(html)).toMatch(/^Questions .*Reading time\. Your answer is not being timed yet\. Question 1 of 4 Show the hold/);
    expect(buttons(html)).toEqual(["Previous (disabled)", "Start answering"]);
  });

  it("then answers: the answer line with Previous and Next ›, and Finish recording on the last question", () => {
    const second = panel(answeringAt(1), STEP_MS + TIMING.readMs);
    expect(textOf(second)).toContain("Your answer time is running. Question 2 of 4");
    expect(buttons(second)).toEqual(["Previous", "Next ›"]);
    expect(buttons(panel(answeringAt(QUESTION_COUNT - 1), (QUESTION_COUNT - 1) * STEP_MS + TIMING.readMs))).toEqual(["Previous", "Finish recording"]);
  });

  it("asks before moving on early, with the time still left", () => {
    const html = renderToStaticMarkup(createElement(MoveOnConfirm, { remainingMs: 83_400, onKeepAnswering: noop, onNext: noop }));
    expect(html).toContain('role="alertdialog"');
    expect(textOf(html)).toBe("Finish this answer? There are 1:24 left on this question. Keep answering Next");
  });
});

describe("the share modal", () => {
  const modal = (exploreLeftMs: number, problem: Parameters<typeof ShareScreenModal>[0]["problem"]) =>
    textOf(renderToStaticMarkup(createElement(ShareScreenModal, { mode: "start", nextQuestion: 1, questionCount: 7, exploreLeftMs, problem, isAsking: false, onShare: noop })));

  it("counts the explore time down, then says recording starts once the screen is shared", () => {
    expect(modal(47_000, null)).toContain("Share the whole screen, not a window or tab, so reviewers see everything you do. The preparation countdown has started: 0:47 remaining.");
    expect(modal(0, null)).toContain("The preparation countdown is over, so recording begins once the screen is shared.");
  });

  it("refuses a single window in red, with Try again", () => {
    const html = renderToStaticMarkup(createElement(ShareScreenModal, { mode: "start", nextQuestion: 1, questionCount: 7, exploreLeftMs: 5_000, problem: { kind: "single_window" }, isAsking: false, onShare: noop }));
    expect(html).toMatch(/<p role="alert" class="error">That was only one window\. Please pick the whole screen so the recording shows everything you present\.<\/p>/);
    // One button: the picture of the picker is cut.
    expect(buttons(html)).toEqual(["Try again"]);
    expect(modal(5_000, { kind: "failed", message: "Screen sharing was cancelled." })).toMatch(/Screen sharing was cancelled\. Share whole screen$/);
  });
});

describe("recording clock and done screens", () => {
  it("shows a red dot and the elapsed recording time", () => {
    const html = renderToStaticMarkup(createElement(RecordingClock, { elapsedMs: 62_900 }));
    expect(html).toContain('class="recording-dot"');
    expect(textOf(html)).toBe("1:02");
    expect(formatElapsed(999)).toBe("0:00");
    expect(shortestAnswerMs(TIMING)).toBe(60);
  });

  it("thanks the candidate with a green check, Share feedback and Back to dashboard", () => {
    const html = renderToStaticMarkup(createElement(DoneScreen, { token: "a".repeat(64), challengeTitle: SAMPLE.title, contact: "support@example.org" }));
    expect(textOf(html)).toBe("All done We have your code and your recording. The hiring team takes it from here. Share feedback Back to dashboard");
    expect(html).toContain('class="done-check"');
    expect(html).toContain('href="mailto:support@example.org?subject=Feedback%20on%20the%20Library%20Loans%20assessment"');
    expect(html).toContain(`href="/c/${"a".repeat(64)}/dashboard"`);
  });

  it("says when the assessment was submitted, in Pacific time", () => {
    const at = new Date("2026-10-23T21:45:00.000Z");
    expect(formatDateAtTime(at)).toBe("Oct 23, 2026 at 2:45 PM PT");
    // The candidate's "Submitted …" lines name the zone in force; deadlines keep PT.
    expect(formatSubmittedAt(at)).toBe("Oct 23, 2026 at 2:45 PM PDT");
    expect(formatSubmittedAt(new Date("2026-12-01T20:00:00.000Z"))).toBe("Dec 1, 2026 at 12:00 PM PST");
    const html = renderToStaticMarkup(createElement(SubmittedCard, { token: "a".repeat(64), challengeTitle: SAMPLE.title, submittedAt: at, contact: "support@example.org" }));
    expect(textOf(html)).toBe("Submitted Oct 23, 2026 at 2:45 PM PDT Share feedback Back to dashboard");
    expect(html).toContain(`href="/c/${"a".repeat(64)}/dashboard"`);
  });
});

describe("an empty or missing NOTES.md on the record page", () => {
  it("says the file is empty instead of a blank rendered pane, without the Rendered / Source switch", () => {
    const html = renderToStaticMarkup(createElement(FileContent, { file: { path: "NOTES.md", bytes: 2, content: " \n" } }));
    expect(textOf(html)).toBe("NOTES.md NOTES.md is empty.");
    expect(html).not.toContain("Rendered");
  });

  it("says when no NOTES.md was submitted, and only then", () => {
    const readme = { path: "README.md", bytes: 9, content: "# Task\n" };
    const without = textOf(renderToStaticMarkup(createElement(FileViewer, { files: [readme], readme: README })));
    expect(without).toContain("No NOTES.md was submitted.");
    const notes = { path: "NOTES.md", bytes: 8, content: "# Notes\n" };
    expect(textOf(renderToStaticMarkup(createElement(FileViewer, { files: [notes, readme], readme: README })))).not.toContain("No NOTES.md was submitted.");
  });
});
