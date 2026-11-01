/** The Challenges pages' data: cards, the read-only configuration, the starter files and the settings they load from. */
import { describe, expect, it } from "vitest";
import { challengeCards, challengePath, challengeTabOf, formatCreatedOn, starterFilePath } from "../lib/challenges/catalog.ts";
import { totalRecordingMs } from "../lib/challenges/configuration.ts";
import { CHALLENGE_SEEDS, parseChallenges } from "../lib/challenges/registry.ts";
import { starterFilesOf } from "../lib/challenges/starter-files.ts";
import { removeCandidate } from "../lib/admin/manage.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { buildTestRun } from "../lib/invite/test-run.ts";
import { createTestContext } from "./helpers.ts";
import { adminDepsOf } from "./mail-helpers.ts";
import { SAMPLE } from "./challenge.ts";

const SECOND_MS = 1_000;

describe("challenge settings", () => {
  it("loads when each challenge was written from its seed, as version 1", () => {
    expect(SAMPLE).toMatchObject({ createdOn: "2026-12-01", version: 1, updatedAt: "2026-12-01T00:00:00.000Z" });
    expect(formatCreatedOn("2026-08-17")).toBe("Aug 17, 2026");
  });

  it("refuses a seed with a bad date or an author field, naming the file and the field", () => {
    const { version: _version, updatedAt: _updatedAt, ...seed } = SAMPLE;
    expect(() => parseChallenges([{ folder: "library-loans", settings: { ...seed, createdOn: "Oct 1" } }], "library-loans")).toThrow(/createdOn/);
    expect(() => parseChallenges([{ folder: "library-loans", settings: { ...seed, createdBy: "Someone" } }], "library-loans")).toThrow(/Unrecognized key/);
  });
});

describe("challenge cards", () => {
  it("shows title and date, Live and Async, team, role, time limit, and the counts with their words", async () => {
    const ctx = await createTestContext();
    try {
      await ctx.newInvite();
      const removed = await ctx.newInvite();
      await removeCandidate(adminDepsOf(ctx, null), removed.token);
      await ctx.deps.invites.create(buildTestRun(SAMPLE, ctx.clock.now()));
      const invites = await ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES);
      expect(invites).toHaveLength(3);
      expect(challengeCards(CHALLENGE_SEEDS, invites)).toEqual([
        {
          id: "library-loans",
          title: "Library Loans",
          role: "Software Engineer",
          roleHref: "/r/roles/software-engineer",
          team: "Engineering",
          timeLimit: "30 min",
          state: "live",
          status: "Live",
          inviteCount: 1,
          candidates: "1 candidate",
          questions: "4 questions",
          createdOn: "Dec 1, 2026",
          href: "/r/assessments/library-loans",
          version: 1,
          isArchived: false,
        },
      ]);
      expect(challengeCards(CHALLENGE_SEEDS, [])[0]?.candidates).toBe("0 candidates");
    } finally {
      await ctx.cleanup();
    }
  });

  it("links each tab, and falls back to Overview for anything else", () => {
    expect(challengePath("library-loans")).toBe("/r/assessments/library-loans");
    expect(challengePath("library-loans", "configuration")).toBe("/r/assessments/library-loans?tab=configuration");
    expect(challengePath("library-loans", "try-it-out")).toBe("/r/assessments/library-loans?tab=try-it-out");
    expect(starterFilePath("library-loans", "loans/desk.py")).toBe("/r/assessments/library-loans?file=loans%2Fdesk.py");
    expect(challengeTabOf("configuration")).toBe("configuration");
    expect(challengeTabOf("try-it-out")).toBe("try-it-out");
    expect(challengeTabOf("grading")).toBe("overview");
    expect(challengeTabOf(undefined)).toBe("overview");
  });
});

describe("challenge recording time", () => {
  it("adds each question's read time to its answer time: Library Loans records 9:20 across 4 questions", () => {
    expect(totalRecordingMs({ readSeconds: 10, questions: [{ text: "Why?", answerSeconds: 90 }, { text: "How?", answerSeconds: 30 }] })).toBe(140 * SECOND_MS);
    expect(totalRecordingMs(SAMPLE)).toBe((9 * 60 + 20) * SECOND_MS);
  });
});

describe("challenge starter files", () => {
  it("lists the 7 starter files by repo path, sorted, with the README readable and the empty NOTES.md", async () => {
    const files = await starterFilesOf(SAMPLE);
    expect(files).toHaveLength(7);
    expect(files.map((file) => file.path)).toEqual(files.map((file) => file.path).toSorted((a, b) => a.localeCompare(b)));
    const readme = files.find((file) => file.path === SAMPLE.readme);
    expect(readme?.content).toMatch(/## Your task/);
    expect(files.map((file) => file.path)).toContain("loans/desk.py");
    expect(files.find((file) => file.path === "NOTES.md")).toEqual({ path: "NOTES.md", bytes: 0, content: "" });
  });

  it("names the folder when a challenge has no starter", async () => {
    await expect(starterFilesOf({ id: "no-such-challenge", starterArchive: null })).rejects.toThrow(/Could not read starter folder .*challenges\/no-such-challenge\/starter/);
  });
});
