/** The note box's action, Copy invite link's log, the history route and the role page's details, behind the reviewer password. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveNoteAction } from "../app/r/[reviewId]/note-actions.ts";
import { GET as historyRoute } from "../app/r/invites/[reviewId]/history/route.ts";
import { inviteAction } from "../app/r/invites/actions.ts";
import { linkCopiedAction } from "../app/r/invites/history-actions.ts";
import type { HistoryEntry } from "../lib/history/timeline.ts";
import { seedOf } from "../lib/challenges/registry.ts";
import { roleOfChallenge, roleViewOf } from "../lib/challenges/roles.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { rolePageData } from "../lib/server/role-page.ts";
import { sessionToken } from "../lib/server/reviewer-auth.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { NOTE_MESSAGES } from "../lib/verdicts/texts.ts";
import { startSession } from "../lib/team/session.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { addActiveMember, createTeamContext, REVIEWER } from "./team-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const PASSWORD = "correct horse battery staple";
const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const session = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
const cache = vi.hoisted(() => ({ refresh: vi.fn() }));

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
  vi.stubEnv("INVITE_FROM", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
  // The break-glass cookie carries its time: made on the test clock.
  session.cookie = sessionToken(PASSWORD);
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  cache.refresh.mockClear();
  await ctx.cleanup();
});

const stores = () => createLocalStores(ctx.dataDir);
const history = async (reviewId: string) => {
  const response = await historyRoute(new Request(`https://coding-assessment.example.test/r/invites/${reviewId}/history`), { params: Promise.resolve({ reviewId }) });
  return { status: response.status, body: (await response.json()) as { readonly entries?: readonly HistoryEntry[]; readonly error?: string } };
};

describe("note action", () => {
  it("refuses without a session, for unknown ids and an empty note", async () => {
    const reviewId = reviewIdFor(await submittedInvite(ctx, 0));
    expect(await saveNoteAction(reviewId, { note: "  " })).toEqual({ ok: false, message: NOTE_MESSAGES.empty });
    expect(await saveNoteAction("nope", { note: "Good" })).toEqual({ ok: false, message: NOTE_MESSAGES.notFound });
    expect(await saveNoteAction("0".repeat(24), { note: "Good" })).toEqual({ ok: false, message: NOTE_MESSAGES.notFound });
    session.cookie = "forged";
    expect(await saveNoteAction(reviewId, { note: "Good" })).toEqual({ ok: false, message: NOTE_MESSAGES.loggedOut });
    expect(await stores().verdicts.list()).toEqual([]);
  });

  it("saves the shared Reviewer's note, changes it on a second save, and answers without a server refresh (the box refreshes the page)", async () => {
    const token = await submittedInvite(ctx, 0);
    expect(await saveNoteAction(reviewIdFor(token), { note: "Good plan" })).toEqual({ ok: true, message: "Note saved." });
    expect(await saveNoteAction(reviewIdFor(token), { note: "Missed the race" })).toEqual({ ok: true, message: "Note saved." });
    expect((await stores().verdicts.listByToken(token)).map(({ reviewer, note, version }) => [reviewer.name, note, version])).toEqual([["Reviewer", "Missed the race", 2]]);
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("puts a logged in team member's own name on their note and in the history", async () => {
    const team = await createTeamContext({ dataDir: ctx.dataDir, start: START });
    const max = await addActiveMember(team.deps, REVIEWER);
    session.cookie = await startSession(team.deps, max);
    const token = await submittedInvite(ctx, 0);
    expect(await saveNoteAction(reviewIdFor(token), { note: "Clean split" })).toEqual({ ok: true, message: "Note saved." });
    expect((await stores().verdicts.listByToken(token)).map((note) => note.reviewer)).toEqual([{ id: max.id, name: "Max Reviewer" }]);
    expect((await history(reviewIdFor(token))).body.entries?.at(-1)).toMatchObject({ title: "Note added", by: "Max Reviewer", detail: "Clean split" });
  });

  it("says why before the candidate submitted", async () => {
    const invite = await ctx.newInvite();
    await ctx.deps.invites.save({ ...invite, version: 1, state: { status: "active", startedAt: START.toISOString(), bootedAt: START.toISOString(), workspace: null, lastError: null } }, invite.version);
    expect(await saveNoteAction(reviewIdFor(invite.token), { note: "Early" })).toEqual({ ok: false, message: NOTE_MESSAGES.notSubmitted });
  });
});

describe("history from the company page", () => {
  it("logs who invited and who copied the link, and serves the history to reviewers only", async () => {
    const invited = await inviteAction({ name: "Ada Lovelace", email: "ada@example.com" });
    if (!invited.ok) throw new Error(invited.message);
    const [invite] = await stores().invites.listByEmail("ada@example.com");
    if (invite === undefined) throw new Error("no invite");
    expect(await linkCopiedAction(invite.token)).toEqual({ ok: true });
    expect(await linkCopiedAction("not a token")).toEqual({ ok: false });

    const shown = await history(reviewIdFor(invite.token));
    expect(shown.status).toBe(HTTP_OK);
    expect(shown.body.entries?.map(({ title, by }) => [title, by])).toEqual([
      ["Invited", "Reviewer"],
      ["Invite link copied", "Reviewer"],
    ]);
    expect((await history("0".repeat(24))).status).toBe(HTTP_NOT_FOUND);
    session.cookie = undefined;
    expect(await history(reviewIdFor(invite.token))).toEqual({ status: HTTP_UNAUTHORIZED, body: { error: "Log in as a reviewer first." } });
    expect(await linkCopiedAction(invite.token)).toEqual({ ok: false });
  });
});

describe("role page", () => {
  it("leaves the card in Review pending after a note: only a decision makes it Reviewed", async () => {
    const token = await submittedInvite(ctx, 0);
    await saveNoteAction(reviewIdFor(token), { note: "A plain note" });
    const role = roleViewOf(roleOfChallenge(seedOf("library-loans")));
    const { board } = await rolePageData(role);
    expect(board.columns.flatMap((column) => column.cards).map((card) => [card.status.label, card.decision])).toEqual([["Review pending", "pending"]]);
  });
});
