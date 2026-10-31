/** The company page's server actions and email preview behind the reviewer password, without email set up. */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extendAction, inviteAction, removeAction, resendAction } from "../app/r/invites/actions.ts";
import { GET as emailPreview } from "../app/r/invites/[reviewId]/email/route.ts";
import { ADMIN_MESSAGES } from "../lib/admin/errors.ts";
import { defaultRolePath } from "../lib/challenges/roles.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { loginPath, REVIEWER_COOKIE, sessionToken } from "../lib/server/reviewer-auth.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";

const PASSWORD = "correct horse battery staple";
const session = vi.hoisted(() => ({ cookie: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "reviewer_session" && session.cookie !== undefined ? { value: session.cookie } : undefined) }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

describe("company actions", () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    // Links leave the app on its own address only (lib/server/request-origin.ts): the test host is this app.
    vi.stubEnv("APP_BASE_URL", "https://coding-assessment.example.test");
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("INVITE_FROM", "");
    // The actions read the real clock; pin it to the test clock's start so deadlines line up.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    // The break-glass cookie carries its time: made on the test clock.
    session.cookie = sessionToken(PASSWORD);
  });
  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  it("refuses everything without a reviewer session", async () => {
    session.cookie = "forged";
    expect(await inviteAction({ name: "Ada", email: "ada@example.com" })).toEqual({ ok: false, message: ADMIN_MESSAGES.loggedOut });
    expect(await removeAction("a".repeat(64))).toEqual({ ok: false, message: ADMIN_MESSAGES.loggedOut });
    expect(await ctx.deps.invites.listByEmail("ada@example.com")).toHaveLength(0);
  });

  it("validates the form, then creates the invite with a link to copy while email is not set up", async () => {
    expect(await inviteAction({ name: " ", email: "ada@example.com" })).toEqual({ ok: false, message: "Enter the candidate's name." });
    expect(await inviteAction({ name: "Ada", email: "not an email" })).toEqual({ ok: false, message: "Enter a valid email address." });
    const result = await inviteAction({ name: "Ada Lovelace", email: "Ada@Example.com" });
    expect(result).toMatchObject({ ok: true, name: "Ada Lovelace", email: "ada@example.com", isEmailed: false, notice: "Email sending is not set up yet" });
    expect(result.ok && result.link).toMatch(/^https:\/\/coding-assessment\.example\.test\/c\/[0-9a-f]{64}$/);
    expect(await inviteAction({ name: "Ada again", email: "ada@example.com" })).toEqual({ ok: false, message: "Candidate with email ada@example.com has already been invited to this assessment." });
  });

  it("extends with a reason, refuses Resend without email, and removes", async () => {
    const invite = await ctx.newInvite();
    expect(await extendAction(invite.token, { days: 3, reason: "", notify: true })).toEqual({ ok: false, message: "Give a reason for the extension." });
    expect(await extendAction(invite.token, { days: 31, reason: "Travelling", notify: true })).toEqual({ ok: false, message: "Extra days must be 1 to 30." });
    const extended = await extendAction(invite.token, { days: 3, reason: "Travelling", notify: true });
    expect(extended).toEqual({ ok: true, message: "Deadline extended. Ada Lovelace's deadline is now Nov 2, 2026 at 11:59 PM PT." });
    expect((await ctx.deps.invites.findByToken(invite.token))?.extension).toMatchObject({ days: 3, reason: "Travelling" });
    expect(await resendAction(invite.token)).toEqual({ ok: false, message: ADMIN_MESSAGES.mailNotReady });
    expect(await removeAction(invite.token)).toEqual({ ok: true, message: "Ada Lovelace was removed." });
    expect(await removeAction("not a token")).toEqual({ ok: false, message: ADMIN_MESSAGES.notFound });
  });
});

describe("email preview", () => {
  let ctx: TestContext;
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  const get = (reviewId: string, cookie: string | null) =>
    emailPreview(new NextRequest(`https://coding-assessment.example.test/r/invites/${reviewId}/email`, { headers: cookie === null ? {} : { cookie: `${REVIEWER_COOKIE}=${cookie}` } }), { params: Promise.resolve({ reviewId }) });

  it("shows reviewers the invitation exactly as sent, and sends everyone else to the login", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    // Links leave the app on its own address only (lib/server/request-origin.ts): the test host is this app.
    vi.stubEnv("APP_BASE_URL", "https://coding-assessment.example.test");
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const invite = await ctx.newInvite();
    const reviewId = reviewIdFor(invite.token);

    const anonymous = await get(reviewId, null);
    expect(anonymous.status).toBe(302);
    expect(anonymous.headers.get("location")).toBe(loginPath(defaultRolePath()));

    const shown = await get(reviewId, sessionToken(PASSWORD));
    expect(shown.headers.get("content-type")).toBe("text/html; charset=utf-8");
    const html = await shown.text();
    expect(html).toContain("<title>[Coding Assessment] Assessment invitation</title>");
    expect(html).toContain(`href="https://coding-assessment.example.test/c/${invite.token}"`);
    expect((await get("0".repeat(24), sessionToken(PASSWORD))).status).toBe(404);
  });
});
