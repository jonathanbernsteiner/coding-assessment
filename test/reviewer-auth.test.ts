import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/r/[reviewId]/media/[name]/route.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import {
  isCorrectPassword,
  isReviewerSession,
  loginPath,
  REVIEWER_COOKIE,
  safeNextPath,
  sessionToken,
} from "../lib/server/reviewer-auth.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { pendingAnswer, submittedInvite } from "./transcription-helpers.ts";

const PASSWORD = "correct horse battery staple";
const REVIEW_ID = reviewIdFor("a".repeat(64));

describe("reviewer password guard", () => {
  it("accepts only the cookie derived from the configured password", () => {
    const cookie = sessionToken(PASSWORD);
    expect(cookie).not.toContain(PASSWORD);
    expect(isReviewerSession(cookie, PASSWORD)).toBe(true);
    expect(isReviewerSession(cookie, `${PASSWORD}!`)).toBe(false);
    expect(isReviewerSession("forged", PASSWORD)).toBe(false);
    expect(isReviewerSession(undefined, PASSWORD)).toBe(false);
  });

  it("stays closed when no password is configured", () => {
    expect(isReviewerSession(sessionToken(""), undefined)).toBe(false);
    expect(isCorrectPassword("", undefined)).toBe(false);
  });

  it("checks the password exactly", () => {
    expect(isCorrectPassword(PASSWORD, PASSWORD)).toBe(true);
    expect(isCorrectPassword(PASSWORD.toUpperCase(), PASSWORD)).toBe(false);
    expect(isCorrectPassword("", PASSWORD)).toBe(false);
  });

  it("only sends reviewers on to reviewer pages after login", () => {
    expect(safeNextPath(`/r/${REVIEW_ID}`)).toBe(`/r/${REVIEW_ID}`);
    expect(safeNextPath("/r")).toBe("/r");
    expect(safeNextPath("/r/invites")).toBe("/r/invites");
    expect(safeNextPath("/r/invites/x")).toBe("/r");
    expect(safeNextPath("/r/dashboard")).toBe("/r/dashboard");
    expect(safeNextPath("/r/roles")).toBe("/r/roles");
    expect(safeNextPath("/r/roles/software-engineer")).toBe("/r/roles/software-engineer");
    for (const unsafe of ["//evil.example", "https://evil.example/r", "/r/../c/x", "/c/abc", "/r/roles/../x", "/r/roles/a/b", undefined, 42]) {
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

  it("is closed for everyone while REVIEWER_PASSWORD is unset", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", "");
    const reviewId = await storeClip();
    expect((await get(reviewId, "q1-screen.mp4", sessionToken(""))).status).toBe(401);
  });
});
