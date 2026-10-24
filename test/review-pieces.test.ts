import { afterEach, describe, expect, it } from "vitest";
import { hasStatus } from "../lib/invite/schema.ts";
import { reviewIdFor, walkthroughVersionOf } from "../lib/review/identity.ts";
import { formatMinutes, sessionFacts } from "../lib/review/session-facts.ts";
import { submissionStatus } from "../lib/review/status.ts";
import { parseRange } from "../lib/server/byte-range.ts";
import { findInviteByReviewId } from "../lib/server/review-page.ts";
import { answerSlots as slotsFor, takesWithAnswers } from "../lib/transcription/answer-windows.ts";
import { formatTimestamp } from "../lib/transcription/timestamps.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";
import { QUESTION_COUNT } from "./challenge.ts";
import { bootAndEnter, createTestContext, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";
import { submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";
import { transcribeWalkthrough } from "../lib/services/transcription.ts";

const MINUTE_MS = 60_000;
let ctx: TestContext;
afterEach(() => ctx?.cleanup());

const stores = () => ({ invites: ctx.deps.invites, transcripts: ctx.transcripts });

describe("review page lookups and status", () => {
  it("finds a started invite by its review id, and nothing for an unknown one", async () => {
    ctx = await createTestContext();
    await ctx.newInvite(); // never opened: no review page
    const code = await submittedInvite(ctx, 0);
    expect((await findInviteByReviewId(stores(), reviewIdFor(code)))?.token).toBe(code);
    expect(await findInviteByReviewId(stores(), "0".repeat(24))).toBeNull();
  });

  it("tells the four stages of a submission apart", async () => {
    ctx = await createTestContext();
    const running = await ctx.newInvite();
    await bootAndEnter(ctx.deps, running.token);
    const code = await submittedInvite(ctx, 0);
    const recorded = await submittedInvite(ctx);
    const transcribed = await submittedInvite(ctx);
    await transcribeWalkthrough(transcriptionDeps(ctx), transcribed, "auto");
    const statusOf = async (token: string) => {
      const invite = await ctx.deps.invites.findByToken(token);
      if (invite === null) throw new Error("missing");
      return submissionStatus(invite, await ctx.transcripts.get(token));
    };
    expect(await Promise.all([running.token, code, recorded, transcribed].map(statusOf))).toEqual(["in_progress", "submitted", "walkthrough_done", "transcribed"]);
  });

  it("counts a transcript of an older walkthrough as not transcribed", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    const { record } = await transcribeWalkthrough(transcriptionDeps(ctx), token, "auto");
    const invite = await ctx.deps.invites.findByToken(token);
    if (invite === null || !hasStatus(invite, "submitted")) throw new Error("not submitted");
    expect(submissionStatus(invite, record)).toBe("transcribed");
    expect(submissionStatus(invite, { ...record, walkthroughVersion: "0".repeat(16) })).toBe("walkthrough_done");
    expect(walkthroughVersionOf(invite)).toBe(record.walkthroughVersion);
  });
});

describe("session facts", () => {
  it("shows start, submit and time used, capped at the limit", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootAndEnter(ctx.deps, invite.token);
    ctx.clock.advance(TIME_LIMIT_MS + 5 * MINUTE_MS);
    const token = invite.token;
    const running = await ctx.deps.invites.findByToken(token);
    if (running === null) throw new Error("missing");
    expect(sessionFacts(running, TIME_LIMIT_MS, ctx.clock.now())).toMatchObject({ submittedAt: null, timeUsedMs: TIME_LIMIT_MS });
    expect(sessionFacts(invite, TIME_LIMIT_MS, ctx.clock.now())).toMatchObject({ startedAt: null, timeUsedMs: null });
    expect(formatMinutes(28 * MINUTE_MS + 10_000)).toBe("28m 10s");
    expect(formatMinutes(TIME_LIMIT_MS)).toBe("30m");
    expect(formatTimestamp(84.9)).toBe("1:24");
  });
});

describe("byte ranges for the video player", () => {
  it.each([
    ["bytes=0-99", { start: 0, end: 99 }],
    ["bytes=500-", { start: 500, end: 999 }],
    ["bytes=-100", { start: 900, end: 999 }],
    ["bytes=900-5000", { start: 900, end: 999 }],
  ])("reads %s", (header, range) => {
    expect(parseRange(header, 1000)).toEqual(range);
  });

  it("sends the whole file for no or unreadable headers and refuses ranges past the end", () => {
    expect(parseRange(null, 1000)).toBeNull();
    expect(parseRange("bytes=0-1,5-9", 1000)).toBeNull();
    expect(parseRange("items=0-1", 1000)).toBeNull();
    expect(parseRange("bytes=1000-", 1000)).toBe("unsatisfiable");
    expect(parseRange("bytes=-0", 1000)).toBe("unsatisfiable");
  });
});

const TAKE = { clientId: "00000000-0000-4000-8000-000000000001", startedAt: "2026-10-23T16:40:00.000Z", mimeTypes: { screen: "video/webm", camera: "video/webm" } };

/** Library Loans's seven questions. */
const answerSlots = (recorded: Walkthrough | null) => slotsFor(recorded, QUESTION_COUNT);

function walkthrough(questions: Walkthrough["questions"]): Walkthrough {
  return {
    status: "submitted", recordedAt: TAKE.startedAt, submittedAt: TAKE.startedAt, recordingDeletedAt: null,
    takes: [{ number: 1, ...TAKE }, { number: 2, ...TAKE }], questions,
  };
}

describe("answer windows from the stored offsets", () => {
  it("gives one slot per question, from answer start to end", () => {
    const slots = answerSlots(walkthrough([
      { index: 0, take: 1, shownAtMs: 100, answerStartedAtMs: 20_100, endedAtMs: 80_000, endReason: "next" },
      { index: 1, take: 1, shownAtMs: 80_000, answerStartedAtMs: 100_000, endedAtMs: null, endReason: "interrupted" },
      { index: 2, take: 2, shownAtMs: 0, answerStartedAtMs: 20_000, endedAtMs: 260_000, endReason: "time_up" },
    ]));
    expect(slots).toHaveLength(7);
    expect(slots[0]).toEqual({ kind: "answered", window: { question: 1, parts: [{ take: 1, startMs: 20_100, endMs: 80_000 }], endReason: "next" } });
    expect(slots[1]).toMatchObject({ window: { question: 2, parts: [{ endMs: null }], endReason: "interrupted" } });
    expect(slots[3]).toEqual({ kind: "not_answered", question: 4 });
    expect(takesWithAnswers(slots)).toEqual([1, 2]);
  });

  it("collects every part of an answer the candidate came back to with Previous, in recording order", () => {
    const slots = answerSlots(walkthrough([
      { index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: 20, endedAtMs: 100, endReason: "next" },
      { index: 1, take: 1, shownAtMs: 100, answerStartedAtMs: 120, endedAtMs: 150, endReason: "previous" },
      { index: 0, take: 1, shownAtMs: 150, answerStartedAtMs: 150, endedAtMs: 190, endReason: "next" },
      { index: 1, take: 1, shownAtMs: 190, answerStartedAtMs: 190, endedAtMs: 220, endReason: "time_up" },
      { index: 2, take: 1, shownAtMs: 220, answerStartedAtMs: null, endedAtMs: 225, endReason: "previous" },
    ]));
    const first = slots[0]?.kind === "answered" ? slots[0].window : null;
    expect(first).toEqual({ question: 1, parts: [{ take: 1, startMs: 20, endMs: 100 }, { take: 1, startMs: 150, endMs: 190 }], endReason: "next" });
    expect(slots[1]).toMatchObject({ window: { parts: [{ startMs: 120, endMs: 150 }, { startMs: 190, endMs: 220 }], endReason: "time_up" } });
    expect(slots[2]).toEqual({ kind: "not_answered", question: 3 });
  });

  it("treats a question that was only read as not answered, and no walkthrough as no answers", () => {
    const slots = answerSlots(walkthrough([{ index: 0, take: 1, shownAtMs: 0, answerStartedAtMs: null, endedAtMs: null, endReason: null }]));
    expect(slots[0]).toEqual({ kind: "not_answered", question: 1 });
    expect(answerSlots(null)).toEqual([]);
  });
});
