/** The Decision dropdown's action, behind the reviewer login. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setDecisionAction } from "../app/r/submissions/actions.ts";
import { DECISION_MESSAGES } from "../lib/decisions/texts.ts";
import { historyEntries } from "../lib/history/timeline.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { sessionToken } from "../lib/server/reviewer-auth.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { startSession } from "../lib/team/session.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { addActiveMember, createTeamContext, REVIEWER } from "./team-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const PASSWORD = "correct horse battery staple";
const session = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
const cache = vi.hoisted(() => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "reviewer_session" && session.cookie !== undefined ? { value: session.cookie } : undefined) }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https" }),
}));
vi.mock("next/cache", () => cache);

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
  vi.stubEnv("DATA_DIR", ctx.dataDir);
  vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
  vi.stubEnv("RESEND_API_KEY", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
  // The break-glass cookie carries its time: made on the test clock.
  session.cookie = sessionToken(PASSWORD);
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  cache.refresh.mockClear();
  cache.revalidatePath.mockClear();
  await ctx.cleanup();
});

const stores = () => createLocalStores(ctx.dataDir);

describe("decision action", () => {
  it("refuses without a session, for unknown ids and unknown decisions", async () => {
    const reviewId = reviewIdFor(await submittedInvite(ctx, 0));
    expect(await setDecisionAction(reviewId, "yes")).toEqual({ ok: false, message: "Choose Pending, Advance or Reject." });
    expect(await setDecisionAction("nope", "advance")).toEqual({ ok: false, message: DECISION_MESSAGES.notFound });
    expect(await setDecisionAction("0".repeat(24), "advance")).toEqual({ ok: false, message: DECISION_MESSAGES.notFound });
    session.cookie = "forged";
    expect(await setDecisionAction(reviewId, "advance")).toEqual({ ok: false, message: DECISION_MESSAGES.loggedOut });
    expect(await stores().decisions.list()).toEqual([]);
    expect(cache.refresh).not.toHaveBeenCalled();
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });

  it("sets the decision as the shared Reviewer, changes it, answers without a server refresh (the dropdown refreshes the page) and leaves the status alone", async () => {
    const token = await submittedInvite(ctx, 0);
    expect(await setDecisionAction(reviewIdFor(token), "advance")).toEqual({ ok: true, decision: "advance" });
    // The pages showing the decision or the Controlled status it makes drop their router cache.
    expect(cache.revalidatePath.mock.calls.map(([path]) => path)).toEqual(["/r/dashboard", "/r/submissions", "/r/roles/[roleId]", "/r/assessments/[id]", "/r/[reviewId]"]);
    expect(await setDecisionAction(reviewIdFor(token), "reject")).toEqual({ ok: true, decision: "reject" });
    expect((await stores().decisions.list()).map(({ decision, decidedBy, version }) => [decision, decidedBy.name, version])).toEqual([["reject", "Reviewer", 2]]);
    expect((await stores().invites.findByToken(token))?.state.status).toBe("submitted");
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("puts a logged in team member's own name on the decision and in the history", async () => {
    const team = await createTeamContext({ dataDir: ctx.dataDir, start: START });
    const max = await addActiveMember(team.deps, REVIEWER);
    session.cookie = await startSession(team.deps, max);
    const token = await submittedInvite(ctx, 0);
    expect(await setDecisionAction(reviewIdFor(token), "advance")).toEqual({ ok: true, decision: "advance" });
    expect((await stores().decisions.get(token))?.decidedBy).toEqual({ id: max.id, name: "Max Reviewer" });
    expect(historyEntries(await stores().events.listByToken(token)).at(-1)).toMatchObject({ title: "Decision: Advance", by: "Max Reviewer" });
  });

  it("says why before the candidate submitted", async () => {
    const invite = await ctx.newInvite();
    await ctx.deps.invites.save({ ...invite, version: 1, state: { status: "active", startedAt: START.toISOString(), bootedAt: START.toISOString(), workspace: null, lastError: null } }, invite.version);
    expect(await setDecisionAction(reviewIdFor(invite.token), "advance")).toEqual({ ok: false, message: DECISION_MESSAGES.notSubmitted });
  });
});
