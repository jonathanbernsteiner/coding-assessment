/** Decisions: Pending by default, Advance or Reject per submission; changes no status, sends nothing, logs every change. */
import { afterEach, describe, expect, it } from "vitest";
import { DECISION_MESSAGES, DecisionError, nextDecision } from "../lib/decisions/rules.ts";
import { decisionInputSchema, decisionRecordSchema } from "../lib/decisions/schema.ts";
import { countPendingDecisions, type DecisionDeps, decisionsByToken, getDecision, setDecision } from "../lib/decisions/service.ts";
import { DECISION_OPTIONS, decisionViewOf } from "../lib/decisions/view.ts";
import { historyEntries } from "../lib/history/timeline.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import type { DecisionRepository } from "../lib/storage/decision-repository.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { submissionListRows } from "../lib/submissions/row.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";

const MAX = { id: "max", name: "Max" };
const ISAAC = { id: "isaac", name: "Isaac" };
const MINUTE_MS = 60_000;
const TOKEN = "a".repeat(64);

describe("the decision schema", () => {
  it("takes Pending, Advance or Reject and nothing else", () => {
    expect(decisionInputSchema.parse("advance")).toBe("advance");
    expect(decisionInputSchema.safeParse("yes").error?.issues[0]?.message).toBe("Choose Pending, Advance or Reject.");
    expect(decisionRecordSchema.safeParse({ token: "nope", decision: "advance", decidedBy: MAX, decidedAt: START.toISOString(), version: 1 }).success).toBe(false);
    expect(decisionRecordSchema.safeParse({ token: TOKEN, decision: "advance", decidedBy: MAX, decidedAt: START.toISOString(), version: 0 }).success).toBe(false);
  });

  it("shows Pending slate, Advance green and Reject red", () => {
    expect(DECISION_OPTIONS.map(({ key, label, tone }) => [key, label, tone])).toEqual([
      ["pending", "Pending", "neutral"],
      ["advance", "Advance", "good"],
      ["reject", "Reject", "bad"],
    ]);
    expect(decisionViewOf("reject")).toEqual({ key: "reject", label: "Reject", tone: "bad" });
  });
});

describe("decision rules", () => {
  it("starts at version 1 and raises it on every change, naming who set it last", () => {
    const first = nextDecision(null, "advance", MAX, TOKEN, START);
    expect(first).toEqual({ token: TOKEN, decision: "advance", decidedBy: MAX, decidedAt: START.toISOString(), version: 1 });
    const later = new Date(START.getTime() + MINUTE_MS);
    expect(nextDecision(first, "reject", ISAAC, TOKEN, later)).toEqual({ token: TOKEN, decision: "reject", decidedBy: ISAAC, decidedAt: later.toISOString(), version: 2 });
  });
});

describe("setting decisions", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  const depsOf = (overrides: Partial<DecisionDeps> = {}): DecisionDeps => {
    const stores = createLocalStores(ctx.dataDir);
    return { invites: stores.invites, decisions: stores.decisions, events: stores.events, now: ctx.clock.now, ...overrides };
  };

  it("is Pending without a row, keeps the last choice, logs every change and leaves the invite as it was", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const before = await ctx.deps.invites.findByToken(token);
    expect(await getDecision(depsOf().decisions, token)).toBe("pending");
    expect(await setDecision(depsOf(), token, "pending", MAX)).toBe("pending");
    expect(await depsOf().decisions.list()).toEqual([]);

    expect(await setDecision(depsOf(), token, "advance", MAX)).toBe("advance");
    ctx.clock.advance(MINUTE_MS);
    expect(await setDecision(depsOf(), token, "advance", ISAAC)).toBe("advance");
    expect(await setDecision(depsOf(), token, "reject", ISAAC)).toBe("reject");
    expect(await getDecision(depsOf().decisions, token)).toBe("reject");
    expect((await depsOf().decisions.list()).map(({ decision, decidedBy, version }) => [decision, decidedBy.name, version])).toEqual([["reject", "Isaac", 2]]);

    const entries = historyEntries(await depsOf().events.listByToken(token)).filter((entry) => entry.type === "decision");
    expect(entries.map(({ title, by }) => [title, by])).toEqual([
      ["Decision: Advance", "Max"],
      ["Decision: Reject", "Isaac"],
    ]);
    expect(await ctx.deps.invites.findByToken(token)).toEqual(before);
  });

  it("refuses before the submit, for unknown and removed candidates", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await expect(setDecision(depsOf(), invite.token, "advance", MAX)).rejects.toThrow(DECISION_MESSAGES.notSubmitted);
    await expect(setDecision(depsOf(), "b".repeat(64), "advance", MAX)).rejects.toThrow(DECISION_MESSAGES.notFound);
    await ctx.deps.invites.save({ ...invite, version: 1, removedAt: START.toISOString() }, invite.version);
    await expect(setDecision(depsOf(), invite.token, "advance", MAX)).rejects.toThrow(new DecisionError(DECISION_MESSAGES.notFound));
  });

  it("gives up with a message after losing the save three times in a row", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const losing: DecisionRepository = { ...depsOf().decisions, save: async () => false };
    await expect(setDecision(depsOf({ decisions: losing }), token, "reject", MAX)).rejects.toThrow(DECISION_MESSAGES.changed);
  });

  it("stores a decision only over the version it read, and refuses a record that does not parse", async () => {
    ctx = await createTestContext();
    const { decisions } = depsOf();
    const first = nextDecision(null, "advance", MAX, TOKEN, START);
    expect(await decisions.save(first, null)).toBe(true);
    expect(await decisions.save(first, null)).toBe(false);
    const changed = nextDecision(first, "reject", ISAAC, TOKEN, START);
    expect(await decisions.save(changed, 5)).toBe(false);
    expect(await decisions.save(changed, 1)).toBe(true);
    expect(await decisions.get(TOKEN)).toEqual(changed);
    expect(await decisions.get("c".repeat(64))).toBeNull();
    expect(await decisions.list()).toEqual([changed]);
    await expect(decisions.save({ ...first, version: 0 }, null)).rejects.toThrow();
    await expect(decisions.get("not a token")).rejects.toThrow(/64 hex/);
  });

  it("puts the decision on the submissions rows and counts the pending ones for the dashboard", async () => {
    ctx = await createTestContext();
    const decided = await submittedInvite(ctx, 0);
    const open = await submittedInvite(ctx, 0);
    const working = await ctx.newInvite();
    await setDecision(depsOf(), decided, "advance", MAX);
    const byToken = await decisionsByToken(depsOf().decisions);
    expect(byToken).toEqual(new Map([[decided, "advance"]]));
    const invites = await ctx.deps.invites.listByStatus(["invited", "submitted"]);
    expect(invites.map((invite) => invite.token)).toEqual(expect.arrayContaining([decided, open, working.token]));
    expect(countPendingDecisions(invites, byToken)).toBe(1);
    const rows = submissionListRows({ invites, records: [], challenges: CHALLENGE_SEEDS, timeLimitOf: () => MINUTE_MS, now: ctx.clock.now(), decisions: byToken });
    const byId = Object.fromEntries(rows.map((row) => [row.reviewId, [row.decision, row.hasSubmission, row.status.list]]));
    expect(byId).toEqual({ [reviewIdFor(decided)]: ["advance", true, "controlled"], [reviewIdFor(open)]: ["pending", true, "completed"], [reviewIdFor(working.token)]: ["pending", false, "invited"] });
    expect(submissionListRows({ invites, records: [], challenges: CHALLENGE_SEEDS, timeLimitOf: () => MINUTE_MS, now: ctx.clock.now() }).map((row) => row.decision)).toEqual(["pending", "pending", "pending"]);
  });
});
