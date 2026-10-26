import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, MAX_CLIP_RESPONSE_BYTES, servedRange } from "../app/r/[reviewId]/media/[name]/route.ts";
import { forceDelete } from "../lib/services/actions/force-delete.ts";
import { createStores } from "../lib/storage/stores.ts";
import { endSession } from "../lib/team/session.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { loginPath, REVIEWER_COOKIE, safeNextPath, sessionToken } from "../lib/server/reviewer-auth.ts";
import { isBreakGlassCookie, isBreakGlassPassword } from "../lib/team/break-glass.ts";
import { logIn } from "../lib/team/login.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { addActiveMember, createTeamContext, OWNER, REVIEWER } from "./team-helpers.ts";
import { pendingAnswer, submittedInvite } from "./transcription-helpers.ts";

const PASSWORD = "correct horse battery staple";
const REVIEW_ID = reviewIdFor("a".repeat(64));

describe("break-glass password guard", () => {
  it("accepts only the cookie derived from the configured password", () => {
    const cookie = sessionToken(PASSWORD);
    expect(cookie).not.toContain(PASSWORD);
    expect(isBreakGlassCookie(cookie, PASSWORD)).toBe(true);
    expect(isBreakGlassCookie(cookie, `${PASSWORD}!`)).toBe(false);
    expect(isBreakGlassCookie("forged", PASSWORD)).toBe(false);
  });

  it("stays closed when no password is configured", () => {
    expect(isBreakGlassCookie(sessionToken(""), undefined)).toBe(false);
    expect(isBreakGlassPassword("", undefined)).toBe(false);
  });

  it("checks the password exactly", () => {
    expect(isBreakGlassPassword(PASSWORD, PASSWORD)).toBe(true);
    expect(isBreakGlassPassword(PASSWORD.toUpperCase(), PASSWORD)).toBe(false);
    expect(isBreakGlassPassword("", PASSWORD)).toBe(false);
  });

  it("only sends reviewers on to reviewer pages after login", () => {
    expect(safeNextPath(`/r/${REVIEW_ID}`)).toBe(`/r/${REVIEW_ID}`);
    expect(safeNextPath("/r")).toBe("/r");
    expect(safeNextPath("/r/invites")).toBe("/r/invites");
    expect(safeNextPath("/r/submissions")).toBe("/r/submissions");
    for (const page of ["/r/settings/individual", "/r/settings/organisation", "/r/settings/emails", "/r/settings/emails/password_reset", "/r/settings/team", "/r/assessments", "/r/assessments/new", "/r/assessments/library-loans", "/r/roles/backend-engineer/settings"]) {
      expect(safeNextPath(page), page).toBe(page);
    }
    expect(safeNextPath("/r/submissions?status=reviewed&q=Admin")).toBe("/r/submissions?status=reviewed&q=Admin");
    expect(safeNextPath("/r/submissions?q=%3Cscript%3E")).toBe("/r/submissions?q=%3Cscript%3E");
    expect(safeNextPath("/r/submissions?next=//evil.example")).toBe("/r/submissions");
    expect(safeNextPath("//evil.example?x=1")).toBe("/r");
    expect(loginPath("/r/submissions?status=reviewed")).toBe("/r/login?next=%2Fr%2Fsubmissions%3Fstatus%3Dreviewed");
    expect(safeNextPath(`/r/${REVIEW_ID}/download`)).toBe(`/r/${REVIEW_ID}`);
    expect(safeNextPath(`/r/${REVIEW_ID}/media/q1-screen.mp4`)).toBe(`/r/${REVIEW_ID}`);
    expect(loginPath(`/r/${REVIEW_ID}/download`)).toBe(`/r/login?next=%2Fr%2F${REVIEW_ID}`);
    for (const bad of ["/r/settings/evil", "/r/settings/emails/../x", "/r/assessments/a/b", "//r/settings/team"]) expect(safeNextPath(bad), bad).toBe("/r");
    expect(safeNextPath("/r/submissions/x")).toBe("/r");
    expect(safeNextPath("/r/settings/team")).toBe("/r/settings/team");
    expect(safeNextPath("/r/settings/retention")).toBe("/r/settings/retention");
    expect(safeNextPath("/r/settings/billing")).toBe("/r");
    expect(safeNextPath("/r/challenges")).toBe("/r/challenges");
    expect(safeNextPath("/r/challenges/library-loans")).toBe("/r/challenges/library-loans");
    expect(safeNextPath("/r/challenges/../login")).toBe("/r");
    expect(safeNextPath("/r/invites/x")).toBe("/r");
    expect(safeNextPath("/r/dashboard")).toBe("/r/dashboard");
    expect(safeNextPath("/r/roles")).toBe("/r/roles");
    expect(safeNextPath("/r/roles/software-engineer")).toBe("/r/roles/software-engineer");
    expect(safeNextPath("/r/settings/emails")).toBe("/r/settings/emails");
    expect(safeNextPath("/r/settings/notifications")).toBe("/r");
    expect(safeNextPath("/r/settings/other")).toBe("/r");
    for (const unsafe of ["//evil.example", "https://evil.example/r", "/r/../c/x", "/c/abc", "/r/roles/../x", "/r/roles/a/b", "/r/setup/abc", undefined, 42]) {
      expect(safeNextPath(unsafe)).toBe("/r");
    }
    expect(loginPath("//evil.example")).toBe("/r/login?next=%2Fr");
  });
});

describe("clip route behind the guard", () => {
  let ctx: TestContext;
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  /** A submitted candidate whose question 1 screen clip holds "0123456789". */
  async function storeClip(): Promise<string> {
    const token = await submittedInvite(ctx);
    const source = join(ctx.dataDir, "clip.mp4");
    await writeFile(source, "0123456789");
    const screen = await ctx.deps.media.putFile(token, "q1-screen.mp4", source);
    const answer = { ...pendingAnswer(1, null), clips: { screen, camera: null, audio: null } };
    await ctx.transcripts.claim(
      { token, walkthroughVersion: "0".repeat(16), runId: "00000000-0000-4000-8000-000000000001", status: "ready", startedAt: new Date(0).toISOString(), finishedAt: null, error: null, model: "whisper-1", questions: [answer] },
      () => true,
    );
    return reviewIdFor(token);
  }

  async function get(reviewId: string, name: string, cookie: string | null, range?: string): Promise<Response> {
    const headers: Record<string, string> = {};
    if (cookie !== null) headers.cookie = `${REVIEWER_COOKIE}=${cookie}`;
    if (range !== undefined) headers.range = range;
    const request = new NextRequest(`http://localhost/r/${reviewId}/media/${name}`, { headers });
    return GET(request, { params: Promise.resolve({ reviewId, name }) });
  }

  it("refuses requests without a valid reviewer cookie and serves ranges with one", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const reviewer = sessionToken(PASSWORD);

    expect((await get(reviewId, "q1-screen.mp4", null)).status).toBe(401);
    expect((await get(reviewId, "q1-screen.mp4", "forged")).status).toBe(401);

    const partial = await get(reviewId, "q1-screen.mp4", reviewer, "bytes=2-5");
    expect(partial.status).toBe(206);
    expect(partial.headers.get("content-type")).toBe("video/mp4");
    expect(partial.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await partial.text()).toBe("2345");
    expect((await get(reviewId, "q1-screen.mp4", reviewer)).status).toBe(200);
    expect((await get(reviewId, "q1-screen.mp4", reviewer, "bytes=20-")).status).toBe(416);
  });

  it("serves only clips the transcript lists, never the transcriber's audio", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const reviewer = sessionToken(PASSWORD);
    expect((await get(reviewId, "q2-screen.mp4", reviewer)).status).toBe(404);
    expect((await get(reviewId, "q1-audio.mp3", reviewer)).status).toBe(404);
    expect((await get(reviewId, "../../invites.json", reviewer)).status).toBe(404);
    expect((await get(REVIEW_ID, "q1-screen.mp4", reviewer)).status).toBe(404);
  });

  it("serves a team member's login, and stops serving break-glass once an owner has a password", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const team = await createTeamContext({ dataDir: ctx.dataDir, breakGlassPassword: PASSWORD, start: new Date() });
    await addActiveMember(team.deps, REVIEWER);
    const login = await logIn(team.deps, { email: REVIEWER.email, password: REVIEWER.password, address: "203.0.113.7" });
    const member = login.ok ? login.cookie : "failed";
    expect((await get(reviewId, "q1-screen.mp4", member)).status).toBe(200);
    expect((await get(reviewId, "q1-screen.mp4", sessionToken(PASSWORD))).status).toBe(200);
    await addActiveMember(team.deps, OWNER);
    expect((await get(reviewId, "q1-screen.mp4", sessionToken(PASSWORD))).status).toBe(401);
    expect((await get(reviewId, "q1-screen.mp4", member)).status).toBe(200);
  });

  it("is closed for everyone while REVIEWER_PASSWORD is unset", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", "");
    const reviewId = await storeClip();
    expect((await get(reviewId, "q1-screen.mp4", sessionToken(""))).status).toBe(401);
  });

  it("never redirects to Storage: the bytes come through the route, so no storage path (it holds the candidate's token) reaches a browser", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const response = await get(reviewId, "q1-screen.mp4", sessionToken(PASSWORD), "bytes=0-");
    expect(response.status).toBe(206);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).toBe("0123456789");
  });

  it("never lets a browser or proxy keep a clip: every answer says no-store (S4-12)", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const whole = await get(reviewId, "q1-screen.mp4", sessionToken(PASSWORD));
    const piece = await get(reviewId, "q1-screen.mp4", sessionToken(PASSWORD), "bytes=0-3");
    expect(whole.headers.get("cache-control")).toBe("no-store");
    expect(piece.headers.get("cache-control")).toBe("no-store");
  });

  it("sends at most 4 MiB per answer, so a long clip fits Vercel's response limit", () => {
    const size = 30 * 1024 * 1024;
    expect(servedRange(null, 10)).toEqual({ range: { start: 0, end: 9 }, isPartial: false });
    expect(servedRange(null, size)).toEqual({ range: { start: 0, end: MAX_CLIP_RESPONSE_BYTES - 1 }, isPartial: true });
    expect(servedRange({ start: 100, end: size - 1 }, size)).toEqual({ range: { start: 100, end: 100 + MAX_CLIP_RESPONSE_BYTES - 1 }, isPartial: true });
    expect(servedRange({ start: 2, end: 5 }, size)).toEqual({ range: { start: 2, end: 5 }, isPartial: true });
  });

  it("stops serving at once after log out, and finds nothing once the candidate is deleted", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const reviewId = await storeClip();
    const team = await createTeamContext({ dataDir: ctx.dataDir, breakGlassPassword: PASSWORD, start: new Date() });
    await addActiveMember(team.deps, OWNER);
    const login = await logIn(team.deps, { email: OWNER.email, password: OWNER.password, address: "203.0.113.7" });
    const cookie = login.ok ? login.cookie : "failed";
    expect((await get(reviewId, "q1-screen.mp4", cookie)).status).toBe(200);
    await endSession(team.deps, cookie);
    expect((await get(reviewId, "q1-screen.mp4", cookie)).status).toBe(401);
    const again = await logIn(team.deps, { email: OWNER.email, password: OWNER.password, address: "203.0.113.7" });
    const fresh = again.ok ? again.cookie : "failed";
    const [invite] = await ctx.deps.invites.listByStatus(["submitted"]);
    await forceDelete(createStores({ backend: "local", dataDir: ctx.dataDir }), invite?.token ?? "");
    expect((await get(reviewId, "q1-screen.mp4", fresh)).status).toBe(404);
    expect(await ctx.deps.media.size(`${invite?.token ?? ""}/q1-screen.mp4`)).toBeNull();
  });
});
