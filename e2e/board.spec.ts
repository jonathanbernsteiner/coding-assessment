/**
 * The dashboard, the role board's search and Filter, and Candidate details against a local next dev.
 *
 *   pnpm exec playwright test e2e/board.spec.ts
 */
import { randomBytes } from "node:crypto";
import { test } from "@playwright/test";
import { runBoardFlow, seedBoard } from "./board-flow.ts";
import { e2eStores } from "./sandbox-helpers.ts";
import { sharedLogin } from "./reviewer-logins.ts";

const ACTION_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 3 * 60_000;
const RUN = randomBytes(4).toString("hex");

test.use({ actionTimeout: ACTION_TIMEOUT_MS });

test("dashboard, role board search and Filter, and Candidate details", async ({ page }) => {
  test.setTimeout(TEST_TIMEOUT_MS);
  const password = process.env.REVIEWER_PASSWORD;
  if (password === undefined || password === "") throw new Error("REVIEWER_PASSWORD is missing in .env.local");
  const doneToken = await seedBoard(e2eStores(), RUN);
  await runBoardFlow(page, { logins: [sharedLogin(password)], run: RUN, doneToken });
});
