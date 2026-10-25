/**
 * The dashboard, the role board's search and Filter, and Candidate details in the browser. Shared by
 * the local run (e2e/board.spec.ts); the seeded
 * names hold a run id, so the checks hold beside other candidates on a shared Preview.
 */
import { expect, type Page } from "@playwright/test";
import { reviewIdFor } from "../lib/review/identity.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import type { Stores } from "../lib/storage/stores.ts";
import { submittedCandidate } from "./company-flow.ts";
import type { ReviewerLogin } from "./reviewer-logins.ts";
import { signInReviewer } from "./reviewer-sign-in.ts";

const ROLE = "Software Engineer";
const ROLE_PATH = "/r/roles/software-engineer";

export interface BoardFlow {
  readonly logins: readonly ReviewerLogin[];
  /** Unique to the run: both seeded names and emails hold it. */
  readonly run: string;
  readonly doneToken: string;
}

export const seededNames = (run: string) => ({ invited: `Board Invited ${run}`, done: `Board Done ${run}` });
export const seededEmails = (run: string) => [`board-invited-${run}@example.com`, `board-done-${run}@example.com`] as const;

/** One candidate still Invited and one who submitted (the newest submission). Returns the submitted one's token. */
export async function seedBoard(stores: Stores, run: string): Promise<string> {
  const [invitedEmail, doneEmail] = seededEmails(run);
  await createInvite({ invites: stores.invites, challenges: stores.challenges, now: () => new Date() }, { name: seededNames(run).invited, email: invitedEmail });
  return submittedCandidate(stores, seededNames(run).done, doneEmail);
}

async function signIn(page: Page, logins: readonly ReviewerLogin[]): Promise<void> {
  await signInReviewer(page, logins, "/r/dashboard");
  await page.waitForURL("**/r/dashboard");
}

/** Quick actions, the role's funnel and the newest submission with its review link. */
async function checkDashboard(page: Page, flow: BoardFlow): Promise<void> {
  const roles = page.getByRole("region", { name: "Roles" });
  await expect(roles.getByRole("link", { name: ROLE })).toHaveAttribute("href", ROLE_PATH);
  await expect(roles).toContainText(/\d+ Pending/);
  await expect(roles).toContainText(/Invited.*In progress.*Submitted/s);
  const recent = page.getByRole("region", { name: "Recent Submissions" });
  await expect(recent.getByRole("link", { name: new RegExp(seededNames(flow.run).done) })).toHaveAttribute("href", `/r/${reviewIdFor(flow.doneToken)}`);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Invite candidate" })).toBeVisible();
  await page.getByRole("dialog", { name: "Invite candidate" }).getByRole("button", { name: "Cancel" }).click();
  await roles.getByRole("link", { name: ROLE }).click();
  await page.waitForURL(`**${ROLE_PATH}`);
}

/** Search narrows every column; Filter's Video missing tick leaves only the card that submitted its code. */
async function searchAndFilter(page: Page, run: string): Promise<void> {
  const names = seededNames(run);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ROLE);
  await page.getByRole("searchbox", { name: "Find a candidate" }).fill(run);
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Not Started" }).getByRole("article", { name: names.invited })).toContainText("Invited");
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("checkbox", { name: "Video missing" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Not Started" })).toContainText("No candidates in this column.");
  await page.getByRole("button", { name: "Clear" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("article")).toHaveCount(2);
}

/** Candidate details beside the board, then Completed's View all. */
async function checkDetails(page: Page, flow: BoardFlow): Promise<void> {
  const name = seededNames(flow.run).done;
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Candidate details" }).click();
  const details = page.getByRole("dialog", { name: "Candidate details" });
  await expect(details.getByRole("heading", { name })).toBeVisible();
  await expect(details).toContainText(`board-done-${flow.run}@example.com`);
  await expect(details.getByRole("link", { name: "Open review" })).toHaveAttribute("href", `/r/${reviewIdFor(flow.doneToken)}`);
  await expect(details.getByRole("region", { name: "Verdicts" })).toBeVisible();
  await expect(details.getByRole("region", { name: "History" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await page.getByRole("region", { name: "Completed" }).getByRole("link", { name: "View all" }).click();
  await page.waitForURL("**/r/submissions");
}

export async function runBoardFlow(page: Page, flow: BoardFlow): Promise<void> {
  await signIn(page, flow.logins);
  await checkDashboard(page, flow);
  await searchAndFilter(page, flow.run);
  await checkDetails(page, flow);
}
