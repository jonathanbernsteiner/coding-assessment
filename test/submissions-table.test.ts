/** The one Submissions table: rows without a review open Candidate details, rows with one carry the list; on an assessment's tab the links stay on the tab and the Assessment column goes. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { offersRemind } from "../components/admin/challenges/remind-button.tsx";
import { SubmissionsTable } from "../components/submissions/submissions-table.tsx";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { ROLE_SEEDS } from "../lib/challenges/roles.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { assessmentLocation, SUBMISSIONS_LOCATION } from "../lib/submissions/location.ts";
import { DEFAULT_QUERY } from "../lib/submissions/params.ts";
import { submissionListRows } from "../lib/submissions/row.ts";
import { createTestContext, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("the Submissions table", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("makes every row a target and drops the Assessment column and the sorting on a challenge's tab", async () => {
    ctx = await createTestContext();
    const done = await submittedInvite(ctx, 0);
    const fresh = await ctx.newInvite();
    const invites = await ctx.deps.invites.listByStatus(ALL_INVITE_STATUSES);
    const rows = submissionListRows({ invites, records: [], challenges: CHALLENGE_SEEDS, roles: ROLE_SEEDS, timeLimitOf: () => TIME_LIMIT_MS, now: ctx.clock.now() });
    const page = renderToStaticMarkup(createElement(SubmissionsTable, { rows, location: SUBMISSIONS_LOCATION, query: { ...DEFAULT_QUERY, sort: "candidate", dir: "asc" } }));
    expect(page).toContain(`href="/r/${reviewIdFor(done)}?from=sort%3Dcandidate%26dir%3Dasc"`);
    expect(page).toContain('aria-label="Candidate details of Ada Lovelace"');
    expect(page.match(/class="submissions-row is-clickable"/g)).toHaveLength(2);
    // Role after Assessment, sortable; the role's title in the row.
    expect(textOf(page)).toMatch(/^Candidate Assessment Role Status Submitted Decision Reviewers/);
    expect(page).toContain('title="Sort by role"');
    expect(page).toContain('<span class="submissions-role-name" title="Software Engineer">Software Engineer</span>');
    expect(page).toContain('class="submissions-sort is-active"');
    const tab = renderToStaticMarkup(createElement(SubmissionsTable, { rows, location: assessmentLocation("/r/assessments/library-loans", "library-loans"), query: DEFAULT_QUERY, showAssessment: false, label: "Submissions of Library Loans" }));
    expect(textOf(tab)).toMatch(/^Candidate Status Submitted Decision Reviewers/);
    // Sorting stays on the tab; the review follows the assessment's list and Close returns to the tab.
    expect(tab).toContain('href="/r/assessments/library-loans?tab=submissions&amp;sort=candidate&amp;dir=asc"');
    expect(tab).toContain(`href="/r/${reviewIdFor(done)}?from=challenge%3Dlibrary-loans&amp;back=%2Fr%2Fassessments%2Flibrary-loans%3Ftab%3Dsubmissions"`);
    expect(tab).toContain('aria-label="Submissions of Library Loans"');
    expect(fresh.token).not.toBe(done);
  });
});

describe("the assessment's Submissions …", () => {
  it("offers Remind only while someone has not started and email is set up, like the board", () => {
    expect(offersRemind(2, true)).toBe(true);
    expect(offersRemind(2, false)).toBe(false);
    expect(offersRemind(0, true)).toBe(false);
  });
});
