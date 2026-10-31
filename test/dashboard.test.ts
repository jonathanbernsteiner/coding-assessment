/** The candidate dashboard: every invite for the link's email, in Ongoing or Previous. */
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "../app/c/[token]/dashboard/page.tsx";
import { CandidateDashboard } from "../components/dashboard/candidate-dashboard.tsx";
import { removeCandidate } from "../lib/admin/manage.ts";
import { DASHBOARD_TEXT, dashboardOf, firstNameOf, possessive } from "../lib/dashboard/cards.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const DAY_MS = 86_400_000;
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("dashboard cards", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("puts not started and started assessments in Ongoing, submitted and expired ones in Previous", async () => {
    ctx = await createTestContext();
    const expired = await ctx.newInvite();
    ctx.clock.advance(8 * DAY_MS);
    const done = await submittedInvite(ctx);
    const working = await ctx.newInvite();
    await bootAndEnter(ctx.deps, working.token);
    ctx.clock.advance(DAY_MS);
    const fresh = await ctx.newInvite();
    const removed = await ctx.newInvite();
    await removeCandidate(adminDepsOf(ctx, null), removed.token);

    const dashboard = dashboardOf(await ctx.deps.invites.listByEmail("ada@example.com"), CHALLENGE_SEEDS, {}, ctx.clock.now());
    expect(dashboard.ongoing.map((card) => [card.token, card.chip])).toEqual([[working.token, "In progress"], [fresh.token, "Not started"]]);
    expect(dashboard.previous.map((card) => [card.token, card.chip])).toEqual([[done, "Submitted"], [expired.token, "Expired"]]);
    expect(dashboard.previous[0]).toMatchObject({ title: "Library Loans", company: "Coding Assessment's Assessment", due: "Due Nov 7, 2026", timeLimit: "30 min", href: `/c/${done}` });
    expect(dashboard.previous[0]?.note).toMatchObject({ tone: "done", text: expect.stringMatching(/^Submitted Oct 31, 2026 at \d{1,2}:\d{2} [AP]M P[DS]T$/) });
    expect(dashboard.ongoing.every((card) => card.note === null)).toBe(true);
    expect(dashboard.ongoing.map((card) => card.action.label)).toEqual(["Open Assessment", "Open Assessment"]);
    // Nothing left to do on a submitted or expired assessment: a plain View link, no primary button.
    expect(dashboard.previous.map((card) => [card.action.label, card.action.isPrimary])).toEqual([["View", false], ["View", false]]);
  });

  it("names the company's assessment with the right possessive", () => {
    expect(DASHBOARD_TEXT.company("Coding Assessment")).toBe("Coding Assessment's Assessment");
    expect(DASHBOARD_TEXT.company("Acme Robotics")).toBe("Acme Robotics' Assessment");
    expect(possessive("Acme Robotics ")).toBe("Acme Robotics'");
    expect(possessive("Siemens AG")).toBe("Siemens AG's");
  });

  it("greets by first name", () => {
    expect(firstNameOf("Ada Lovelace")).toBe("Ada");
    expect(firstNameOf("  Cher ")).toBe("Cher");
  });

  it("renders Welcome, the tabs and a card with Open Assessment ›", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const dashboard = dashboardOf([invite], CHALLENGE_SEEDS, {}, ctx.clock.now());
    const html = renderToStaticMarkup(createElement(CandidateDashboard, { token: invite.token, firstName: "Ada", tab: "ongoing", dashboard }));
    expect(textOf(html)).toBe("Welcome, Ada Ongoing Previous Library Loans Not started Coding Assessment's Assessment Due Oct 30, 2026 30 min Open Assessment ›");
    expect(html).toContain(`<a class="tab" aria-current="page" href="/c/${invite.token}/dashboard?tab=ongoing">Ongoing</a>`);
    expect(html).toContain(`href="/c/${invite.token}"`);
    const previous = renderToStaticMarkup(createElement(CandidateDashboard, { token: invite.token, firstName: "Ada", tab: "previous", dashboard }));
    expect(textOf(previous)).toBe("Welcome, Ada Ongoing Previous No previous assessments yet.");
  });
});

describe("dashboard page", () => {
  let ctx: TestContext;
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  async function render(token: string, tab?: string): Promise<string> {
    const page = await DashboardPage({ params: Promise.resolve({ token }), searchParams: Promise.resolve(tab === undefined ? {} : { tab }) });
    return textOf(renderToStaticMarkup(page as ReactElement));
  }

  it("lists only the invites of the link's own email, and opens on the tab of the link's assessment", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    const mine = await createInvite({ ...ctx.deps, now: () => new Date() }, { name: "Ada Lovelace", email: "ada@example.com" });
    await createInvite({ ...ctx.deps, now: () => new Date() }, { name: "Grace Hopper", email: "grace@example.com" });
    const text = await render(mine.token);
    expect(text).toMatch(/^Welcome, Ada Ongoing Previous Library Loans Not started/);
    expect(text.match(/Open Assessment/g)).toHaveLength(1);
    expect(await render(mine.token, "previous")).toContain("No previous assessments yet.");
  });

  it("is not found for an unknown or a removed candidate's link", async () => {
    ctx = await createTestContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    const invite = await createInvite({ ...ctx.deps, now: () => new Date() }, { name: "Ada", email: "ada@example.com" });
    await removeCandidate({ ...adminDepsOf(ctx, null), now: () => new Date() }, invite.token);
    await expect(render(invite.token)).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(render("b".repeat(64))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});
