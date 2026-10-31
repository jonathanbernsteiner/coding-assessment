/**
 * Coming back to an unfinished walkthrough: everything recorded so far
 * stays, the record page continues at the next unanswered question without fresh explore time,
 * and the candidate dashboard and the company side say "Video missing" until it is in.
 */
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import WalkthroughPage from "../app/c/[token]/walkthrough/page.tsx";
import { CandidateDashboard } from "../components/dashboard/candidate-dashboard.tsx";
import { RecordRoom } from "../components/walkthrough/record-room.tsx";
import { boardStatusOf } from "../lib/admin/status.ts";
import { dashboardOf } from "../lib/dashboard/cards.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { recordWalkthroughEvent, startExploreClock, WalkthroughClosedError } from "../lib/services/index.ts";
import { exploreLeftMs, isVideoMissing, walkthroughStepOf } from "../lib/walkthrough/resume.ts";
import { QUESTION_TEXTS, README } from "./challenge.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";
import { startTakeEvent, TIMING } from "./walkthrough-helpers.ts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const SECOND_MS = 1_000;
const EXPLORE_MS = 60 * SECOND_MS;
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

let ctx: TestContext;
afterEach(async () => {
  vi.unstubAllEnvs();
  await ctx.cleanup();
});

async function load(token: string): Promise<Invite> {
  const invite = await ctx.deps.invites.findByToken(token);
  if (invite === null) throw new Error("no invite");
  return invite;
}

describe("the explore clock", () => {
  it("runs from the first visit of the record page and is never started again", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const first = await startExploreClock(ctx.deps, token);
    expect(first).toBe(ctx.clock.now().toISOString());
    ctx.clock.advance(20 * SECOND_MS);
    expect(await startExploreClock(ctx.deps, token)).toBe(first);
    expect((await load(token)).state).toMatchObject({ status: "submitted", exploreStartedAt: first, walkthrough: null });
  });

  it("continues from where it was, or is skipped once used", () => {
    const startedAt = "2026-10-23T16:00:00.000Z";
    expect(exploreLeftMs(null, EXPLORE_MS, new Date("2026-10-23T18:00:00.000Z"))).toBe(EXPLORE_MS);
    expect(exploreLeftMs(startedAt, EXPLORE_MS, new Date("2026-10-23T16:00:20.000Z"))).toBe(40 * SECOND_MS);
    expect(exploreLeftMs(startedAt, EXPLORE_MS, new Date("2026-10-23T17:00:00.000Z"))).toBe(0);
  });

  it("refuses to start once the walkthrough is submitted", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx);
    await expect(startExploreClock(ctx.deps, token)).rejects.toBeInstanceOf(WalkthroughClosedError);
  });
});

describe("where a walkthrough continues", () => {
  it("goes from the intro to the record page once that opened, and is done only once submitted", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const stateOf = async () => {
      const invite = await load(token);
      if (!hasStatus(invite, "submitted")) throw new Error("not submitted");
      return invite.state;
    };
    expect(walkthroughStepOf(await stateOf())).toBe("intro");
    await startExploreClock(ctx.deps, token);
    expect(walkthroughStepOf(await stateOf())).toBe("record");
    await recordWalkthroughEvent(ctx.deps, token, startTakeEvent(0));
    expect(walkthroughStepOf(await stateOf())).toBe("record");
    expect(isVideoMissing(await load(token))).toBe(true);
    const done = await submittedInvite(ctx);
    expect(isVideoMissing(await load(done))).toBe(false);
  });

  it("skips the intro and the breather when the candidate comes back after the record page opened", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    const token = await submittedInvite(ctx, 0);
    const render = async () => textOf(renderToStaticMarkup((await WalkthroughPage({ params: Promise.resolve({ token }) })) as ReactElement));
    expect(await render()).toContain("The video walkthrough");
    await startExploreClock(ctx.deps, token);
    await expect(render()).rejects.toThrow(`NEXT_REDIRECT /c/${token}/record`);
  });

  it("opens the record page with the explore time that is left, and says when it is up", () => {
    const html = (leftMs: number) =>
      textOf(
        renderToStaticMarkup(
          createElement(RecordRoom, {
            finishedView: null,
            token: "d".repeat(64),
            title: "Library Loans",
            files: [],
            initialProgress: { status: "not_started", take: null, nextIndex: 0 },
            exploreLeftMs: leftMs,
            isExploreStarted: true,
            timing: TIMING,
            questions: QUESTION_TEXTS,
            readme: README,
          }),
        ),
      );
    expect(html(1_000)).toContain("The preparation countdown has started: 0:01 remaining.");
    expect(html(0)).toContain("The preparation countdown is over, so recording begins once the screen is shared.");
  });
});

describe("Video missing", () => {
  it("keeps the assessment under Ongoing on the dashboard, with Continue walkthrough ›", async () => {
    ctx = await createTestContext();
    const token = await submittedInvite(ctx, 0);
    const dashboard = dashboardOf([await load(token)], CHALLENGE_SEEDS, {}, ctx.clock.now());
    expect(dashboard.previous).toEqual([]);
    expect(dashboard.ongoing[0]).toMatchObject({ chip: "Video missing", action: { label: "Continue walkthrough", isPrimary: true }, href: `/c/${token}` });
    expect(dashboard.ongoing[0]?.note).toEqual({ tone: "missing", text: expect.stringMatching(/^Code submitted Oct 23, 2026 at \d{1,2}:\d{2} [AP]M P[DS]T\. Your video walkthrough is still missing\.$/) });
    const html = renderToStaticMarkup(createElement(CandidateDashboard, { token, firstName: "Ada", tab: "ongoing", dashboard }));
    expect(html).toContain('<span class="chip chip-missing">Video missing</span>');
    expect(textOf(html)).toContain("Your video walkthrough is still missing. Continue walkthrough ›");
    expect(html).not.toContain("Submitted Oct");
  });

  it("shows the same state on the company side, then Submitted once the walkthrough is in", async () => {
    ctx = await createTestContext();
    const missing = await submittedInvite(ctx, 3);
    const done = await submittedInvite(ctx);
    expect(boardStatusOf(await load(missing), null, ctx.clock.now())).toBe("video_missing");
    expect(boardStatusOf(await load(done), null, ctx.clock.now())).toBe("submitted");
  });
});
