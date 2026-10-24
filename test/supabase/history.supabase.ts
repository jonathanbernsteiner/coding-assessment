/** Verdicts and the candidate history in real tables: compare and set, one event per fact, append only. */
import { inject } from "vitest";
import { afterEach, describe, expect, it } from "vitest";
import type { NewInviteEvent } from "../../lib/history/events.ts";
import { submitAssessment } from "../../lib/services/index.ts";
import { createServiceClient } from "../../lib/storage/supabase/client.ts";
import { nextVerdict, VERDICT_MESSAGES } from "../../lib/verdicts/rules.ts";
import { recordVerdict } from "../../lib/verdicts/service.ts";
import { bootAndEnter, START, type TestContext } from "../helpers.ts";
import { createSupabaseTestContext, newToken, testStores } from "./context.ts";
import { supabaseCredentials } from "./database.ts";

const PARALLEL = 6;
const MAX = { id: "max", name: "Max" };
const ISAAC = { id: "isaac", name: "Isaac" };
const at = (seconds: number) => new Date(START.getTime() + seconds * 1_000).toISOString();
const event = (token: string, key: string, seconds: number): NewInviteEvent => ({ token, type: "link_copied", key, at: at(seconds), actor: MAX });
const tableOf = (base: string) => `${inject("supabaseTest").tablePrefix}${base}`;
const client = () => createServiceClient(supabaseCredentials());

describe("Supabase history", () => {
  it("stores each fact once, however often and however concurrently it is logged, oldest first", async () => {
    const { events } = testStores();
    const token = newToken();
    const counts = await Promise.all(Array.from({ length: PARALLEL }, () => events.append([event(token, "b", 2), event(token, "b", 2), event(token, "a", 1)])));
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(2);
    expect(await events.append([event(token, "a", 1), event(token, "c", 0)])).toBe(1);
    expect((await events.listByToken(token)).map((stored) => [stored.key, stored.actor?.name, stored.backfilled])).toEqual([
      ["c", "Max", false],
      ["a", "Max", false],
      ["b", "Max", false],
    ]);
    expect(await events.listByToken(newToken())).toEqual([]);
  });

  it("refuses to change or delete a stored event", async () => {
    const { events } = testStores();
    const token = newToken();
    await events.append([event(token, "a", 1)]);
    const changed = await client().from(tableOf("invite_events")).update({ type: "removed" }).eq("token", token).select("key");
    expect(changed.error?.message).toMatch(/permission denied/);
    const deleted = await client().from(tableOf("invite_events")).delete().eq("token", token).select("key");
    expect(deleted.error?.message).toMatch(/permission denied/);
    expect((await events.listByToken(token)).map((stored) => stored.type)).toEqual(["link_copied"]);
  });

  it("logs a candidate's run through the Supabase stores", async () => {
    const ctx: TestContext = await createSupabaseTestContext();
    try {
      const invite = await ctx.newInvite();
      await bootAndEnter(ctx.deps, invite.token);
      await submitAssessment(ctx.deps, invite.token, "candidate");
      const types = (await testStores().events.listByToken(invite.token)).map((stored) => stored.type);
      expect(types).toEqual(["invited", "workspace_booted", "first_entry", "submitted"]);
    } finally {
      await ctx.cleanup();
    }
  });
});

describe("Supabase verdicts", () => {
  let ctx: TestContext | null = null;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = null;
  });

  it("creates once, changes only over the version read, and lets one of many concurrent changes win", async () => {
    const { verdicts } = testStores();
    const token = newToken();
    const first = nextVerdict(null, { decision: "yes", note: "" }, MAX, token, START);
    const creates = await Promise.all(Array.from({ length: PARALLEL }, () => verdicts.save(first, null)));
    expect(creates.filter(Boolean)).toHaveLength(1);
    const changed = nextVerdict(first, { decision: "no", note: "Second look" }, MAX, token, new Date(at(60)));
    const changes = await Promise.all(Array.from({ length: PARALLEL }, () => verdicts.save(changed, first.version)));
    expect(changes.filter(Boolean)).toHaveLength(1);
    expect(await verdicts.save(changed, first.version)).toBe(false);
    await verdicts.save(nextVerdict(null, { decision: "yes", note: "" }, ISAAC, token, new Date(at(120))), null);
    expect((await verdicts.listByToken(token)).map(({ reviewer, decision, version }) => [reviewer.id, decision, version])).toEqual([
      ["max", "no", 2],
      ["isaac", "yes", 1],
    ]);
    expect((await verdicts.list()).filter((verdict) => verdict.token === token)).toHaveLength(2);
  });

  it("has the database refuse a No without a note, whatever the app sends", async () => {
    const token = newToken();
    const bad = { ...nextVerdict(null, { decision: "yes", note: "" }, MAX, token, START), decision: "no" };
    const { error } = await client().from(tableOf("verdicts")).insert({ token, reviewer_id: MAX.id, data: bad });
    expect(error?.message).toMatch(/verdicts_no_needs_note/);
  });

  it("records verdicts of a submitted assessment and logs them to the history", async () => {
    ctx = await createSupabaseTestContext();
    const invite = await ctx.newInvite();
    const stores = { ...testStores(), now: ctx.clock.now };
    await expect(recordVerdict(stores, invite.token, MAX, { decision: "yes", note: "" })).rejects.toThrow(VERDICT_MESSAGES.notSubmitted);
    await bootAndEnter(ctx.deps, invite.token);
    await submitAssessment(ctx.deps, invite.token, "candidate");
    await recordVerdict(stores, invite.token, MAX, { decision: "yes", note: "" });
    await recordVerdict(stores, invite.token, MAX, { decision: "no", note: "Missed the race" });
    const logged = (await stores.events.listByToken(invite.token)).filter((stored) => stored.type === "verdict");
    expect(logged.map((stored) => stored.type === "verdict" && [stored.decision, stored.isEdit])).toEqual([
      ["yes", false],
      ["no", true],
    ]);
  });
});
