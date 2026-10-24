/**
 * The company invite page and the candidate dashboard in Chromium against a local next dev, with
 * email sending switched off (playwright.config.ts empties RESEND_API_KEY): no sandbox, no email.
 *
 *   pnpm exec playwright test e2e/invites.spec.ts
 */
import { test } from "@playwright/test";
import { runCompanyFlow, submittedCandidate } from "./company-flow.ts";
import { e2eStores } from "./sandbox-helpers.ts";
import { sharedLogin } from "./reviewer-logins.ts";

const ACTION_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 3 * 60_000;

test.use({ actionTimeout: ACTION_TIMEOUT_MS });

test("invite, card menu, dashboard and remove on the company page", async ({ page, context }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const password = process.env.REVIEWER_PASSWORD;
  if (password === undefined || password === "") throw new Error("REVIEWER_PASSWORD is missing in .env.local");
  const token = await submittedCandidate(e2eStores(), "Done Candidate", "e2e-done@example.com");
  await runCompanyFlow(page, context, { logins: [sharedLogin(password)], email: "e2e-company@example.com", done: { name: "Done Candidate", token } });
});
