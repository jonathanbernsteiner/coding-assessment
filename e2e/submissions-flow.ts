/**
 * The Submissions table and a review header in the browser: the old /r link, search, the Decision
 * dropdown and reviewer column, the tiles, Filter, a row click and the header's chips, tabs and stat cards. Shared by the local run
 * (e2e/submissions.spec.ts).
 */
import { expect, type Page } from "@playwright/test";
import { reviewIdFor } from "../lib/review/identity.ts";
import type { Stores } from "../lib/storage/stores.ts";
import { submittedCandidate } from "./company-flow.ts";
import type { ReviewerLogin } from "./reviewer-logins.ts";
import { signInReviewer } from "./reviewer-sign-in.ts";

export interface SubmissionsFlow {
  readonly logins: readonly ReviewerLogin[];
  /** Unique to the run: every seeded name and email holds it, so the search finds only them. */
  readonly run: string;
  readonly tokens: readonly [string, string];
}

const REVIEWER = { id: "e2e-reviewer", name: "Max Weber" } as const;

/** Two candidates who submitted their code (no video yet: "Video missing"), the second one later; the first has a Yes from Max Weber. */
export async function seedSubmissions(stores: Stores, run: string): Promise<readonly [string, string]> {
  const first = await submittedCandidate(stores, `First ${run}`, `first-${run}@example.com`);
  const second = await submittedCandidate(stores, `Second ${run}`, `second-${run}@example.com`);
  const at = new Date().toISOString();
  const isSaved = await stores.verdicts.save({ token: first, reviewer: REVIEWER, decision: "yes", note: "", createdAt: at, updatedAt: at, version: 1 }, null);
  if (!isSaved) throw new Error("The seeded verdict was not saved");
  return [first, second];
}

const rowsOf = (page: Page) => page.getByRole("table", { name: "Submissions" }).locator("tbody tr");

/** Signs in through the bare /r link, which lands on the Dashboard, then opens Submissions. */
async function signIn(page: Page, logins: readonly ReviewerLogin[]): Promise<void> {
  await signInReviewer(page, logins, "/r");
  await page.waitForURL("**/r/dashboard");
  await page.goto("/r/submissions");
  await expect(page.getByRole("heading", { level: 1, name: "Submissions" })).toBeVisible();
}

async function searchSortAndFilter(page: Page, run: string): Promise<void> {
  await page.getByRole("searchbox", { name: "Find a candidate" }).fill(run);
  await page.waitForURL(`**/r/submissions?q=${run}`);
  await expect(rowsOf(page)).toHaveCount(2);
  await expect(rowsOf(page).first()).toContainText(`Second ${run}`);
  await expect(rowsOf(page).first()).toContainText("Video missing");
  await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);
  const first = rowsOf(page).filter({ hasText: `First ${run}` });
  await expect(first.getByRole("img", { name: `Reviewed by ${REVIEWER.name}` })).toHaveText("MW");

  const decision = first.getByRole("combobox", { name: `Decision for First ${run}` });
  await expect(decision).toHaveValue("pending");
  await decision.selectOption("advance");
  await expect(decision).toHaveValue("advance");
  await expect(decision).toBeEnabled();
  await page.reload();
  await expect(rowsOf(page).filter({ hasText: `First ${run}` }).getByRole("combobox", { name: `Decision for First ${run}` })).toHaveValue("advance");

  await page.getByRole("link", { name: "Decided" }).click();
  await page.waitForURL(/tile=decided/);
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowsOf(page).first()).toContainText(`First ${run}`);
  await page.getByRole("link", { name: "Decided" }).click();
  await page.waitForURL((url) => !url.searchParams.has("tile"));

  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Pending" }).click();
  await page.waitForURL(/decision=pending/);
  await expect(rowsOf(page)).toHaveCount(1);
  await expect(rowsOf(page).first()).toContainText(`Second ${run}`);
  await page.getByRole("menuitemcheckbox", { name: "Expired" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Expired" })).toHaveAttribute("aria-checked", "true");
  await page.waitForURL(/status=expired/);
  await expect(page.getByText("No submissions match")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Clear filters" }).click();
  await page.waitForURL("**/r/submissions");
}

async function reviewHeader(page: Page, run: string, token: string): Promise<void> {
  await page.goto(`/r/submissions?q=${run}`);
  await rowsOf(page).filter({ hasText: `First ${run}` }).locator("td").nth(1).click();
  await page.waitForURL(`**/r/${reviewIdFor(token)}`);
  await expect(page.getByRole("heading", { level: 1, name: `First ${run}` })).toBeVisible();
  await expect(page.locator(".ui-page-title")).toContainText("Library Loans");
  await expect(page.locator(".ui-page-title")).toContainText("Video missing");
  await expect(page.getByText(`first-${run}@example.com`)).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Review sections" });
  await expect(tabs.getByRole("link")).toHaveText(["Summary", "Code", "Recording", "AI chats", "Activity", "Feedback"]);
  const stats = page.locator("dl.review-stats > div");
  await expect(stats).toHaveCount(3);
  await expect(stats.nth(1)).toContainText("Submitted");
  await expect(stats.nth(2)).toContainText("Time used");
  await page.getByRole("link", { name: "Close" }).click();
  await page.waitForURL("**/r/submissions");
}

export async function runSubmissionsFlow(page: Page, flow: SubmissionsFlow): Promise<void> {
  await signIn(page, flow.logins);
  await searchSortAndFilter(page, flow.run);
  await reviewHeader(page, flow.run, flow.tokens[0]);
}
