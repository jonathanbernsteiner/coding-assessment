/** The review summary card's numbers: commits, walkthrough answers and files touched. */
import { describe, expect, it } from "vitest";
import { SAMPLE } from "./challenge.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { commitCount, commitsOf, filesTouched, walkthroughAnswers } from "../lib/review/overview-stats.ts";
import { START } from "./helpers.ts";

const invited = buildInvite({ name: "Ada Lovelace", email: "ada@example.com", challengeId: "library-loans" }, SAMPLE, START);

describe("commitsOf", () => {
  it("reads the candidate's commits off the oneline log, oldest first, without the starter commit", () => {
    expect(commitsOf("9f8e7d6 Add the key\n1a2b3c4 Split the report\n436c545 starter\n")).toEqual([
      { hash: "1a2b3c4", subject: "Split the report" },
      { hash: "9f8e7d6", subject: "Add the key" },
    ]);
  });

  it("keeps a last commit that is not the starter, and yields nothing for git's error text or no log", () => {
    expect(commitsOf("abc1234 notes\n")).toEqual([{ hash: "abc1234", subject: "notes" }]);
    expect(commitsOf("fatal: not a git repository")).toEqual([]);
    expect(commitsOf(null)).toEqual([]);
  });
});

describe("commitCount", () => {
  it("counts the candidate's commits, 0 for a log with only the starter or none, and null when the log is missing or git's error", () => {
    expect(commitCount("9f8e7d6 Add the key\n1a2b3c4 Split the report\n436c545 starter\n")).toBe(2);
    expect(commitCount("436c545 starter\n")).toBe(0);
    expect(commitCount("")).toBe(0);
    expect(commitCount("fatal: not a git repository")).toBeNull();
    expect(commitCount(null)).toBeNull();
  });
});

describe("walkthroughAnswers", () => {
  const withQuestions = (questions: readonly { index: number; answerStartedAtMs: number | null }[]): Invite => ({
    ...invited,
    state: {
      status: "submitted",
      startedAt: null,
      submittedAt: START.toISOString(),
      reason: "candidate",
      submission: null,
      collectionError: null,
      exploreStartedAt: null, questionSnapshot: null, reopen: null, walkthroughArchive: [],
      walkthrough: {
        status: "submitted",
        recordedAt: START.toISOString(),
        submittedAt: START.toISOString(),
        recordingDeletedAt: null,
        takes: [],
        questions: questions.map((question) => ({ ...question, take: 1, shownAtMs: 0, endedAtMs: null, endReason: null })),
      },
    },
  });

  it("counts the questions whose answer started, once each, out of the challenge's", () => {
    const invite = withQuestions([
      { index: 0, answerStartedAtMs: 1 },
      { index: 0, answerStartedAtMs: 5 },
      { index: 1, answerStartedAtMs: null },
      { index: 2, answerStartedAtMs: 9 },
    ]);
    expect(walkthroughAnswers(invite, 7)).toEqual({ answered: 2, total: 7 });
  });

  it("is 0 before a walkthrough", () => {
    expect(walkthroughAnswers(invited, 7)).toEqual({ answered: 0, total: 7 });
  });
});

describe("filesTouched", () => {
  const starter = [
    { path: "README.md", bytes: 5, content: "hello" },
    { path: "app/main.py", bytes: 3, content: "a=1" },
  ];

  it("counts new and changed files, not the unchanged ones", () => {
    const submitted = [...starter.slice(0, 1), { path: "app/main.py", bytes: 3, content: "a=2" }, { path: "NOTES.md", bytes: 2, content: "hi" }];
    expect(filesTouched(submitted, starter)).toBe(2);
  });

  it("is null when the submission could not be read", () => {
    expect(filesTouched(null, starter)).toBeNull();
  });
});
