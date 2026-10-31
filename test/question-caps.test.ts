/**
 * The stored shapes never cap a walkthrough at the seven questions of the first challenge.
 */
import { afterEach, describe, expect, it } from "vitest";
import { challengeFormSchema, MAX_CONFIGURED_QUESTIONS, MAX_QUESTIONS } from "../lib/challenges/schema.ts";
import { inviteSchema } from "../lib/invite/schema.ts";
import { transcriptRecordSchema } from "../lib/transcription/record.ts";
import { MAX_VISITS, walkthroughSchema } from "../lib/walkthrough/schema.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const VISITS = 30;
const MANY_QUESTIONS = 12;

let ctx: TestContext | undefined;
afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe("question caps", () => {
  it("keeps the configured maximum under the stored one, and the visits cap far above both", () => {
    expect(MAX_CONFIGURED_QUESTIONS).toBeLessThanOrEqual(MAX_QUESTIONS);
    expect(MAX_VISITS).toBeGreaterThan(MAX_QUESTIONS);
    const questions = Array.from({ length: MAX_CONFIGURED_QUESTIONS }, (_, index) => ({ text: `Question ${index + 1}`, answerSeconds: 120 }));
    expect(challengeFormSchema.safeParse({ timeLimitMinutes: 30, deadlineDays: 7, readSeconds: 20, questions }).success).toBe(true);
    expect(challengeFormSchema.safeParse({ timeLimitMinutes: 30, deadlineDays: 7, readSeconds: 20, questions: [...questions, questions[0]] }).success).toBe(false);
  });

  it("reads back a stored invite whose walkthrough has many more visits than questions", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 4);
    const stored = await ctx.deps.invites.findByToken(token);
    if (stored === null || stored.state.status !== "submitted" || stored.state.walkthrough === null) throw new Error("not submitted with a walkthrough");
    const { walkthrough } = stored.state;
    // Previous and Next add a visit each: 30 visits over the same four questions, as a real candidate going back and forth leaves them.
    const first = walkthrough.questions[0];
    if (first === undefined) throw new Error("no visits");
    const questions = Array.from({ length: VISITS }, (_, visit) => ({ ...first, index: visit % 4, shownAtMs: visit * 30_000, answerStartedAtMs: visit * 30_000 + 1_000, endedAtMs: visit * 30_000 + 20_000 }));
    const next = { ...stored, version: stored.version + 1, state: { ...stored.state, walkthrough: { ...walkthrough, questions } } };
    expect(await ctx.deps.invites.save(next, stored.version)).toBe(true);
    const parsed = inviteSchema.safeParse(JSON.parse(JSON.stringify(await ctx.deps.invites.findByToken(token))));
    expect(parsed.success).toBe(true);
    const read = parsed.success && parsed.data.state.status === "submitted" ? parsed.data.state.walkthrough : null;
    expect(read?.questions.length).toBe(VISITS);
    expect(walkthroughSchema.safeParse(read).success).toBe(true);
  });

  it("stores a transcript record with twelve questions", () => {
    const question = (number: number) => ({
      question: number,
      status: "not_answered",
      take: null,
      startMs: null,
      endMs: null,
      endReason: null,
      durationSeconds: null,
      clips: { screen: null, camera: null, audio: null },
      text: "",
      segments: [],
      error: null,
    });
    const record = {
      token: "a".repeat(64),
      walkthroughVersion: "0123456789abcdef",
      runId: "00000000-0000-4000-8000-000000000001",
      status: "ready",
      startedAt: "2026-10-25T00:00:00.000Z",
      finishedAt: "2026-10-25T00:01:00.000Z",
      error: null,
      model: "test",
      questions: Array.from({ length: MANY_QUESTIONS }, (_, index) => question(index + 1)),
    };
    expect(transcriptRecordSchema.safeParse(record).success).toBe(true);
  });
});
