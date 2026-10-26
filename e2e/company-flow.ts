/**
 * The company invite page and the candidate dashboard in the browser, with email sending off:
 * shared by the local run (e2e/invites.spec.ts).
 */
import { randomBytes } from "node:crypto";
import { type BrowserContext, expect, type Page } from "@playwright/test";
import { reviewIdFor } from "../lib/review/identity.ts";
import { bootWorkspace } from "../lib/services/boot.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { submitAssessment } from "../lib/services/submit.ts";
import type { Stores } from "../lib/storage/stores.ts";
import { createFakeGateway, TIME_LIMIT_MS } from "../test/helpers.ts";
import type { ReviewerLogin } from "./reviewer-logins.ts";
import { signInReviewer } from "./reviewer-sign-in.ts";

const NOT_SET_UP = "Email sending is not set up yet";
/** Unique to the run: Previews share one database, and another run may have an Ada on the board at the same time. */
const NAME = `Ada Lovelace ${randomBytes(3).toString("hex")}`;
const ROLE_PATH = "/r/roles/software-engineer";

export interface CompanyFlow {
  readonly logins: readonly ReviewerLogin[];
  /** Lower case; the dialog gets it in mixed case. */
  readonly email: string;
  readonly done: { readonly name: string; readonly token: string };
}

/** A candidate who submitted, straight in the store with a fake sandbox, for the Completed column. */
export async function submittedCandidate(stores: Stores, name: string, email: string): Promise<string> {
  const deps = { ...stores, workspaces: createFakeGateway().gateway, now: () => new Date(), timeLimitMsOf: () => TIME_LIMIT_MS };
  const invite = await createInvite(deps, { name, email });
  await bootWorkspace(deps, invite.token);
  await submitAssessment(deps, invite.token, "candidate");
  return invite.token;
}

/** The old invite page leads to the role's board, through the login. */
async function signIn(page: Page, logins: readonly ReviewerLogin[]): Promise<void> {
  await signInReviewer(page, logins, "/r/invites");
  await page.waitForURL(`**${ROLE_PATH}`);
}

async function choose(page: Page, name: string, item: string): Promise<void> {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** Invite, then the duplicate check. Returns the link the dialog shows. */
async function invite(page: Page, email: string): Promise<string> {
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite candidate" });
  // One challenge: the choice is fixed to it, the default.
  await expect(dialog.getByRole("combobox")).toHaveValue("library-loans");
  await expect(dialog.getByRole("combobox")).toContainText("Library Loans");
  await expect(dialog.getByRole("combobox")).toBeDisabled();
  await dialog.getByLabel("Name").fill(NAME);
  await dialog.getByLabel("Email").fill(email.toUpperCase());
  await dialog.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(dialog.getByText(`Invite created for ${NAME}.`)).toBeVisible();
  const link = (await dialog.locator("code").innerText()).trim();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("region", { name: "Not Started" }).getByRole("article", { name: NAME })).toContainText("Invited");

  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await dialog.getByLabel("Name").fill("Ada Again");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(`Candidate with email ${email} has already been invited to this assessment.`);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  return link;
}

/** Copy invite link, Send invitation without email, Extend deadline, and the menu each status offers. */
async function useMenu(page: Page, link: string, done: CompanyFlow["done"]): Promise<void> {
  await choose(page, NAME, "Copy invite link");
  await expect(page.getByRole("status")).toHaveText("Invite link copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await choose(page, NAME, "Send invitation");
  await expect(page.getByRole("status")).toHaveText(NOT_SET_UP);

  await choose(page, NAME, "Extend deadline");
  const extend = page.getByRole("dialog", { name: "Extend deadline" });
  await expect(extend.getByLabel("Extra days")).toHaveValue("3");
  await expect(extend.getByText(/^New deadline: /)).toBeVisible();
  await extend.getByLabel("Reason").fill("Travelling this week");
  await extend.getByRole("button", { name: "Extend by 3d" }).click();
  await expect(page.getByRole("status")).toContainText(`Deadline extended. ${NAME}'s deadline is now `);
  await choose(page, NAME, "Candidate details");
  const details = page.getByRole("dialog", { name: "Candidate details" });
  await expect(details).toContainText(NAME);
  await expect(details).toContainText("Travelling this week");
  await details.getByRole("link", { name: "Close candidate details" }).click();
  await expect(details).toHaveCount(0);

  await page.getByRole("button", { name: `Actions for ${NAME}` }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Candidate details", "Send invitation", "Copy invite link", "Extend deadline (+3d)", "Remove candidate"]);
  await page.keyboard.press("Escape");
  const completed = page.getByRole("region", { name: "Completed" });
  await expect(completed.getByRole("link", { name: done.name })).toHaveAttribute("href", `/r/${reviewIdFor(done.token)}`);
  await page.getByRole("button", { name: `Actions for ${done.name}` }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Candidate details", "View report"]);
  await page.keyboard.press("Escape");
}

/** The whole flow; ends with the invited candidate removed and their link dead. */
export async function runCompanyFlow(page: Page, context: BrowserContext, flow: CompanyFlow): Promise<void> {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, flow.logins);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Software Engineer");
  // Never send real email from a test: stop here unless sending is off.
  await expect(page.getByText(NOT_SET_UP).first()).toBeVisible();
  const link = await invite(page, flow.email);
  await useMenu(page, link, flow.done);

  const candidate = await context.newPage();
  await candidate.goto(`${new URL(link).pathname}/dashboard`);
  await expect(candidate.getByRole("heading", { level: 1 })).toHaveText("Welcome, Ada");
  await expect(candidate.getByRole("article")).toContainText("Not started");

  await choose(page, NAME, "Remove candidate");
  await page.getByRole("dialog", { name: `Remove ${NAME}?` }).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(`${NAME} was removed.`);
  await expect(page.getByRole("article", { name: NAME })).toHaveCount(0);
  await candidate.goto(new URL(link).pathname);
  await expect(candidate.getByRole("heading", { name: "Link not valid" })).toBeVisible();
}
