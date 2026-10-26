import { afterEach, describe, expect, it } from "vitest";
import type { Challenge } from "../lib/challenges/schema.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { bootWorkspace, recordWalkthroughEvent, startExploreClock, submitAssessment } from "../lib/services/index.ts";
import { transcribeWalkthrough } from "../lib/services/transcription.ts";
import type { Summarizer } from "../lib/transcription/summaries.ts";
import { questionsOf, withInviteQuestions } from "../lib/walkthrough/questions.ts";
import { QUESTION_COUNT, QUESTION_TEXTS } from "./challenge.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { fakeCutter, transcriptionDeps } from "./transcription-helpers.ts";
import { startTakeEvent } from "./walkthrough-helpers.ts";

const ANSWER_MS = 30_000;
const textsOf = (questions: readonly { readonly text: string }[]) => questions.map((question) => question.text);

let ctx: TestContext;
afterEach(() => ctx.cleanup());

async function stored(token: string): Promise<Invite> {
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null) throw new Error("gone");
  return invite;
}

/** Setup, Save: question 2 moved to the top and the last one removed. */
async function reorderAndRemove(): Promise<Challenge> {
  const current = await ctx.deps.challenges.get("library-loans");
  const [first, second, ...rest] = current.questions;
  if (first === undefined || second === undefined) throw new Error("too few questions");
  const next = { ...current, questions: [second, first, ...rest.slice(0, -1)], version: current.version + 1 };
  if (!(await ctx.deps.challenges.save(next, current.version))) throw new Error("not saved");
  return next;
}

/** Every answer in one take, then Finish. */
async function answerAll(token: string, count: number): Promise<void> {
  await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(0));
  for (let index = 0; index < count; index += 1) {
    const at = index * ANSWER_MS;
    await recordWalkthroughEvent(ctx.deps, token, { type: "question_shown", take: 1, index, atMs: at });
    await recordWalkthroughEvent(ctx.deps, token, { type: "answer_started", take: 1, index, atMs: at + 1_000 });
    await recordWalkthroughEvent(ctx.deps, token, { type: "question_ended", take: 1, index, atMs: at + 20_000, reason: "next" });
  }
  await recordWalkthroughEvent(ctx.deps, token, { type: "complete" });
}

describe("the questions a walkthrough asked", () => {
  it("are copied when the record page opens and survive a reorder and a removal in Setup", async () => {
    ctx = await createTestContext();
    const { token } = await ctx.newInvite();
    await bootWorkspace(ctx.deps, token);
    await submitAssessment(ctx.deps, token, "candidate");
    await startExploreClock(ctx.deps, token);
    const changed = await reorderAndRemove();

    // The candidate still gets all seven, in the order they started with: the record page and the server agree.
    const opened = await stored(token);
    expect(textsOf(withInviteQuestions(opened, changed).questions)).toEqual(QUESTION_TEXTS);
    await answerAll(token, QUESTION_COUNT);

    const done = await stored(token);
    expect(hasStatus(done, "submitted") && done.state.walkthrough?.status).toBe("submitted");
    expect(textsOf(questionsOf(done, changed))).toEqual(QUESTION_TEXTS);

    // Transcription cuts seven answers and summarises each against the question it answered.
    const counts: number[] = [];
    const asked: string[] = [];
    const cutter = fakeCutter(ctx);
    const summarizer: Summarizer = {
      modelId: "fake-summarizer",
      summarize: async ({ question }) => {
        asked.push(question);
        return "A summary.";
      },
    };
    const clips = { cut: (...args: Parameters<typeof cutter.cut>) => (counts.push(args[2]), cutter.cut(...args)) };
    const outcome = await transcribeWalkthrough(transcriptionDeps(ctx, { clips, summarizer }), token, "auto");
    expect(outcome.record.status).toBe("ready");
    expect(counts).toEqual([QUESTION_COUNT]);
    // The fake cutter leaves question 2 silent: no summary for it.
    expect(asked).toEqual(QUESTION_TEXTS.filter((_, index) => index !== 1));
  });

  it("are the assessment's current ones until the record page opens, and for invites from before the copy", async () => {
    ctx = await createTestContext();
    const { token } = await ctx.newInvite();
    await bootWorkspace(ctx.deps, token);
    await submitAssessment(ctx.deps, token, "candidate");
    const changed = await reorderAndRemove();
    const before = await stored(token);
    expect(hasStatus(before, "submitted") && before.state.questionSnapshot).toBeNull();
    expect(textsOf(questionsOf(before, changed))).toEqual(textsOf(changed.questions));
    await startExploreClock(ctx.deps, token);
    expect(textsOf(questionsOf(await stored(token), await reorderAndRemove()))).toEqual(textsOf(changed.questions));
  });
});
