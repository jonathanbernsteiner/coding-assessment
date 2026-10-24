/** The history as the real flows write it: candidate run, company actions, failures and the backfill. */
import { SAMPLE } from "./challenge.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminDeps } from "../lib/admin/deps.ts";
import { inviteCandidate } from "../lib/admin/invite-candidate.ts";
import { extendDeadline, removeCandidate, resendInvitation } from "../lib/admin/manage.ts";
import { backfillHistory } from "../lib/history/backfill.ts";
import type { InviteEvent } from "../lib/history/events.ts";
import { withInviteHistory } from "../lib/history/logging.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import { submitAssessment, syncInvite } from "../lib/services/index.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import { transcribeWalkthrough } from "../lib/services/transcription.ts";
import type { EventRepository } from "../lib/storage/event-repository.ts";
import { createJsonFileInviteRepository } from "../lib/storage/json-file-invite-repository.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { bootAndEnter, createTestContext, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";
import { createMemoryMailer, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite, transcriptionDeps } from "./transcription-helpers.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const MAX = { id: "max", name: "Max" };
const ADA = { name: "Ada Lovelace", email: "ada@example.com", challengeId: "library-loans" } as const;

let ctx: TestContext;
afterEach(async () => {
  vi.restoreAllMocks();
  await ctx.cleanup();
});

const historyOf = (token: string) => createLocalStores(ctx.dataDir).events.listByToken(token);
const typesOf = (events: readonly InviteEvent[]) => events.map((event) => event.type);

function companyDeps(mailer: AdminDeps["mailer"]): AdminDeps {
  const stores = createLocalStores(ctx.dataDir, MAX);
  return { invites: stores.invites, challenges: stores.challenges, roles: stores.roles, transcripts: stores.transcripts, mailer, settings: createJsonFileSettingsRepository(ctx.dataDir), now: ctx.clock.now };
}

describe("history written by the candidate's flow", () => {
  it("logs invite, boot, submit, walkthrough and transcription once each", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    await submitAssessment(ctx.deps, token, "candidate");
    await transcribeWalkthrough(transcriptionDeps(ctx), token, "auto");
    const events = await historyOf(token);
    expect(typesOf(events)).toEqual(["invited", "workspace_booted", "submitted", "walkthrough_started", "walkthrough_finished", "transcribed"]);
    expect(events.every((event) => event.actor === null && !event.backfilled)).toBe(true);
    expect(events.find((event) => event.type === "submitted")).toMatchObject({ reason: "candidate" });
  });

  it("logs the first entry once, and a submit by the clock as automatic", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    ctx.clock.advance(MINUTE_MS);
    await bootAndEnter(ctx.deps, invite.token);
    await bootAndEnter(ctx.deps, invite.token);
    ctx.clock.advance(TIME_LIMIT_MS + MINUTE_MS);
    await syncInvite(ctx.deps, invite.token);
    const events = await historyOf(invite.token);
    expect(typesOf(events)).toEqual(["invited", "workspace_booted", "first_entry", "submitted"]);
    expect(events.at(-1)).toMatchObject({ reason: "time_up", at: ctx.clock.now().toISOString() });
  });
});

describe("history written by the company's actions", () => {
  it("logs who invited, emailed, extended (old and new deadline) and removed", async () => {
    ctx = await createTestContext();
    const { mailer } = createMemoryMailer();
    const deps = companyDeps(mailer);
    const { invite } = await inviteCandidate(deps, ADA, ORIGIN);
    ctx.clock.advance(DAY_MS);
    await resendInvitation(deps, invite.token, ORIGIN);
    ctx.clock.advance(MINUTE_MS);
    const { invite: extended } = await extendDeadline(deps, invite.token, { days: 3, reason: "Travelling", notify: true }, ORIGIN);
    ctx.clock.advance(MINUTE_MS);
    await removeCandidate(deps, invite.token);

    const events = await historyOf(invite.token);
    expect(typesOf(events)).toEqual(["invited", "email_sent", "email_resent", "deadline_extended", "email_resent", "removed"]);
    expect(events.every((event) => event.actor?.name === "Max")).toBe(true);
    expect(events.find((event) => event.type === "deadline_extended")).toMatchObject({ days: 3, reason: "Travelling", from: invite.deadline, to: extended.deadline });
  });
});

describe("history logging never gets in the way", () => {
  it("keeps the save when the history cannot be written, and logs why", async () => {
    ctx = await createTestContext();
    const failing: EventRepository = { append: () => Promise.reject(new Error("history down")), listByToken: () => Promise.resolve([]) };
    const invites = withInviteHistory(createJsonFileInviteRepository(ctx.dataDir), failing, MAX);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const invite = buildInvite(ADA, SAMPLE, ctx.clock.now());
    await invites.create(invite);
    expect(await invites.save({ ...invite, version: 1, removedAt: ctx.clock.now().toISOString() }, invite.version)).toBe(true);
    expect((await invites.findByToken(invite.token))?.removedAt).not.toBeNull();
    expect(errors.mock.calls.map(([line]) => String(line))).toEqual([
      expect.stringContaining("Log history events invited of invite"),
      expect.stringContaining("Log history events removed of invite"),
    ]);
  });

  it("diffs a save against a fresh read when this repository never saw the invite", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const fresh = createLocalStores(ctx.dataDir, MAX).invites;
    expect(await fresh.save({ ...invite, version: 1, removedAt: ctx.clock.now().toISOString() }, invite.version)).toBe(true);
    expect(await fresh.save({ ...invite, version: 9 }, invite.version)).toBe(false);
    expect(typesOf(await historyOf(invite.token))).toEqual(["invited", "removed"]);
  });
});

describe("backfill", () => {
  it("rebuilds the history of invites stored before it, and adds nothing the second time", async () => {
    ctx = await createTestContext();
    const raw = createJsonFileInviteRepository(ctx.dataDir);
    const old = buildInvite(ADA, SAMPLE, ctx.clock.now());
    await raw.create({ ...old, emailedAt: ctx.clock.now().toISOString() });
    const submitted = await submittedInvite(ctx);
    const stores = createLocalStores(ctx.dataDir);

    expect(await backfillHistory(stores)).toEqual({ invites: 2, added: 2 });
    expect(await backfillHistory(stores)).toEqual({ invites: 2, added: 0 });
    const events = await historyOf(old.token);
    expect(events.map((event) => [event.type, event.backfilled])).toEqual([
      ["invited", true],
      ["email_sent", true],
    ]);
    expect((await historyOf(submitted)).every((event) => !event.backfilled)).toBe(true);
  });
});
