/**
 * The Submissions table and a review header in Chromium against a local next dev: no sandbox, no email.
 *
 *   pnpm exec playwright test e2e/submissions.spec.ts
 */
import { randomBytes } from "node:crypto";
import { test } from "@playwright/test";
import { e2eStores } from "./sandbox-helpers.ts";
import { runSubmissionsFlow, seedSubmissions } from "./submissions-flow.ts";
import { sharedLogin } from "./reviewer-logins.ts";

const ACTION_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 3 * 60_000;
const RUN = randomBytes(4).toString("hex");

test.use({ actionTimeout: ACTION_TIMEOUT_MS });

test("search, filter, sort and open a review from the Submissions table", async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const password = process.env.REVIEWER_PASSWORD;
  if (password === undefined || password === "") throw new Error("REVIEWER_PASSWORD is missing in .env.local");
  const tokens = await seedSubmissions(e2eStores(), RUN);
  await runSubmissionsFlow(page, { logins: [sharedLogin(password)], run: RUN, tokens });
});
