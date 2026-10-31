/** Live activity end to end on the fake workspace: live reads and their cache, the stored view after the submit, the route's login, the panel's markup. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/r/[reviewId]/capture/route.ts";
import { ActivityMap } from "../components/capture/activity-map.tsx";
import { LiveCapture } from "../components/capture/live-capture.tsx";
import { RecentActivity } from "../components/capture/recent-activity.tsx";
import { CAPTURE_TTL_MS, loadCapture } from "../lib/capture/load.ts";
import { SECRET_MASK } from "../lib/capture/redact.ts";
import type { CaptureAnswer, CaptureView } from "../lib/capture/schema.ts";
import { CAPTURE_MISSING_TEXT, CAPTURE_UNAVAILABLE_TEXT } from "../lib/capture/texts.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { sessionToken } from "../lib/server/reviewer-auth.ts";
import { resetWorkspace, submitAssessment } from "../lib/services/index.ts";
import { ARTIFACT_NAMES, artifactKeyOf } from "../lib/storage/artifact-store.ts";
import { captureText, FAKE_KEY } from "./capture-fixtures.ts";
import { bootAndEnter, createTestContext, gone, type TestContext } from "./helpers.ts";

const PASSWORD = "correct horse battery staple";
const session: { cookie?: string } = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "reviewer_session" && session.cookie !== undefined ? { value: session.cookie } : undefined) }),
  headers: async () => new Headers({ host: "coding-assessment.example.test" }),
}));

let ctx: TestContext;

/** How long the fake gateway takes to create the new sandbox of a reset: the window the test reads in. */
const RESET_WINDOW_MS = 8_000;
const POLL_MS = 5;

/** The invite as soon as the reset has marked it "resetting" (the reset sets it before it creates). */
async function waitForResetting(token: string): Promise<Invite> {
  const deadline = Date.now() + RESET_WINDOW_MS;
  while (Date.now() < deadline) {
    const invite = await ctx.deps.invites.findByToken(token);
    if (invite === null) throw new Error("invite gone");
    if (invite.state.status === "resetting") return invite;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error("the reset never reached the resetting state");
}
afterEach(async () => {
  vi.unstubAllEnvs();
  delete session.cookie;
  await ctx.cleanup();
});

const viewOf = (answer: CaptureAnswer): CaptureView => {
  if (answer.status !== "ok") throw new Error(`no view: ${answer.message}`);
  return answer.view;
};

async function activeInvite() {
  const invite = await ctx.newInvite();
  return bootAndEnter(ctx.deps, invite.token);
}

describe("loadCapture, live", () => {
  it("reads the running workspace and serves every ask within the TTL from that one read", async () => {
    ctx = await createTestContext({ activity: captureText() });
    const invite = await activeInvite();
    const first = viewOf(await loadCapture(ctx.deps, invite));
    expect(first.source).toBe("live");
    expect(first.counts).toEqual({ prompt: 0, commit: 2, command: 3, edit: 2, ai_write: 0 });
    expect(first.missing).toEqual([]);
    await loadCapture(ctx.deps, invite);
    expect(ctx.fake.captured).toEqual(["sbx-1"]);
    ctx.clock.advance(CAPTURE_TTL_MS);
    await loadCapture(ctx.deps, invite);
    expect(ctx.fake.captured).toEqual(["sbx-1", "sbx-1"]);
  });

  it("never reads a withdrawn candidate's stopped workspace: one final line", async () => {
    ctx = await createTestContext({ activity: captureText() });
    const active = await activeInvite();
    const withdrawn = { ...active, withdrawn: { at: new Date().toISOString(), reason: "Took another offer" } };
    expect(await loadCapture(ctx.deps, withdrawn)).toEqual({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.withdrawn, isFinal: true });
    expect(ctx.fake.captured).toEqual([]);
    const html = renderToStaticMarkup(h(LiveCapture, { reviewId: reviewIdFor(active.token), detailHref: null, finalNote: CAPTURE_UNAVAILABLE_TEXT.withdrawn }));
    expect(html).toContain("Withdrawn: the workspace was stopped, nothing more is recorded.");
    expect(html).not.toContain("Reading the workspace");
  });

  it("says when the workspace is gone or could not be read, and when there is none", async () => {
    ctx = await createTestContext({ activity: captureText(), captureFailures: [gone(), new Error("network down")] });
    const invite = await activeInvite();
    expect(await loadCapture(ctx.deps, invite)).toEqual({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.gone });
    ctx.clock.advance(CAPTURE_TTL_MS);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadCapture(ctx.deps, invite)).toEqual({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.failed });
    const notStarted = await ctx.newInvite();
    expect(await loadCapture(ctx.deps, notStarted)).toEqual({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.notStarted });
  });

  it("names a workspace without the live history (booted before it existed)", async () => {
    ctx = await createTestContext({ activity: captureText({ history: null }) });
    const view = viewOf(await loadCapture(ctx.deps, await activeInvite()));
    expect(view.missing).toEqual([{ stream: "commands", reason: CAPTURE_MISSING_TEXT.commandsOff }]);
  });
});

describe("loadCapture, after the submit", () => {
  it("builds the view from what the submit stored, the secrets masked in the stored text", async () => {
    ctx = await createTestContext({ activity: captureText() });
    const invite = await activeInvite();
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    const stored = (await ctx.deps.artifacts.get(artifactKeyOf(invite.token, ARTIFACT_NAMES.activity)))?.toString("utf8") ?? "";
    expect(stored).toContain(`export OPENAI_API_KEY=${SECRET_MASK}`);
    expect(stored).not.toContain(FAKE_KEY.slice(0, 8));

    const view = viewOf(await loadCapture(ctx.deps, submitted));
    expect(view.source).toBe("stored");
    expect(view.counts.command).toBe(3);
    expect(view.counts.edit).toBe(2);
    // The fake workspace stores no commit log; its git log holds one commit above the starter, as the Commits tile counts. The stored AI prompts record is empty, not missing.
    expect(view.missing).toEqual([{ stream: "commits", reason: CAPTURE_MISSING_TEXT.noCommitLog(true, 1) }]);
    expect(CAPTURE_MISSING_TEXT.noCommitLog(true, 1)).toBe("No dated commit log was stored for this submission (an older submission), so its 1 commit (the Commits tile, from the git log) is not on the map. This says nothing about the candidate.");
    if (submitted.state.status !== "submitted") throw new Error("not submitted");
    expect(view.readAt).toBe(submitted.state.submittedAt);
  });

  it("says edits and commands were not kept for a submission from before", async () => {
    ctx = await createTestContext();
    const invite = await activeInvite();
    const submitted = await submitAssessment(ctx.deps, invite.token, "candidate");
    const view = viewOf(await loadCapture(ctx.deps, submitted));
    expect(view.missing.map((missing) => missing.reason)).toEqual([CAPTURE_MISSING_TEXT.noCommitLog(true, 1), CAPTURE_MISSING_TEXT.storedBeforeCapture, CAPTURE_MISSING_TEXT.storedBeforeCapture]);
  });

  it("says so while the workspace is reset", async () => {
    // The reset holds the invite at "resetting" while the new sandbox is created; a wide window and a
    // poll for that state keep the test independent of machine load.
    ctx = await createTestContext({ createDelayMs: RESET_WINDOW_MS, activity: captureText() });
    const invite = await activeInvite();
    const resetting = resetWorkspace(ctx.deps, invite.token);
    const during = await waitForResetting(invite.token);
    expect(await loadCapture(ctx.deps, during)).toEqual({ status: "unavailable", message: CAPTURE_UNAVAILABLE_TEXT.resetting });
    await resetting;
  }, RESET_WINDOW_MS * 3);
});

describe("the capture route", () => {
  async function get(reviewId: string): Promise<Response> {
    return GET(new Request(`http://localhost/r/${reviewId}/capture`), { params: Promise.resolve({ reviewId }) });
  }

  it("answers only a logged in reviewer, by review id, with the stored view after the submit", async () => {
    ctx = await createTestContext({ activity: captureText() });
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", PASSWORD);
    const invite = await activeInvite();
    await submitAssessment(ctx.deps, invite.token, "candidate");
    const reviewId = reviewIdFor(invite.token);

    expect((await get(reviewId)).status).toBe(401);
    session.cookie = "forged";
    expect((await get(reviewId)).status).toBe(401);
    session.cookie = sessionToken(PASSWORD);
    expect((await get("0".repeat(24))).status).toBe(404);
    expect((await get("not-an-id")).status).toBe(404);
    const answer = await get(reviewId);
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    const body = (await answer.json()) as CaptureAnswer;
    expect(viewOf(body).source).toBe("stored");
    expect(JSON.stringify(body)).not.toContain(invite.token);
  });
});

describe("the missing commit log's line", () => {
  it("names the date only for a submission before the log, and the git log's count the Commits tile shows", () => {
    expect(CAPTURE_MISSING_TEXT.noCommitLog(false, 3)).toBe("No dated commit log was stored for this submission, so its 3 commits (the Commits tile, from the git log) are not on the map. This says nothing about the candidate.");
    expect(CAPTURE_MISSING_TEXT.noCommitLog(false, null)).toBe("No dated commit log was stored for this submission. This says nothing about the candidate.");
  });

  it("puts a dash, not 0, in the map's column of a stream nothing was stored for", () => {
    const day = { key: "2026-10-25", label: "Sun, Oct 25", counts: [], levels: [], hours: 1, commits: 0, prompts: 2, edits: 0 };
    const html = renderToStaticMarkup(h(ActivityMap, { days: [day], missing: ["commits", "edits"] }));
    expect(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("Sun, Oct 25 1 — 2 — ");
  });
});

describe("the panel's parts", () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

  it("draws the map's day, ticks, totals and a hint per cell", async () => {
    ctx = await createTestContext({ activity: captureText() });
    const view = viewOf(await loadCapture(ctx.deps, await activeInvite()));
    const html = renderToStaticMarkup(h(ActivityMap, { days: view.days, missing: [] }));
    expect(textOf(html)).toBe("Activity map PT 12 AM 6 AM 12 PM 6 PM h commits prompts edits Sun, Oct 25 2 2 0 3");
    expect(html).toContain('title="Sun, Oct 25, 3 PM PT: 7 events"');
    expect(html.match(/class="cap-cell"/g)).toHaveLength(24);
  });

  it("shows the chips with their counts, one line per missing reason and the newest rows", async () => {
    ctx = await createTestContext();
    const invite = await activeInvite();
    const view = viewOf(await loadCapture(ctx.deps, await submitAssessment(ctx.deps, invite.token, "candidate")));
    const text = textOf(renderToStaticMarkup(h(RecentActivity, { view })));
    // Commits, commands and edits were not stored: "—", not a 0 that reads as nothing done.
    expect(text).toContain("All 0 Prompts 0 Commits — Commands — Edits — AI writes 0");
    expect(text.split(CAPTURE_MISSING_TEXT.storedBeforeCapture)).toHaveLength(2);
    expect(text).toContain("Nothing yet.");
  });
});
