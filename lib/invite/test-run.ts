/** "Test runs" on a challenge page: a test invite a company member runs as the candidate. Pure. */
import type { Challenge } from "../challenges/schema.ts";
import { buildInvite } from "./new-invite.ts";
import { type Invite, newInviteInputSchema } from "./schema.ts";

const HOUR_MS = 3_600_000;
/** Test runs are deleted this long after they were made (cron /api/cron/test-runs, hourly). */
export const TEST_RUN_LIFETIME_HOURS = 24;
export const TEST_RUN_LIFETIME_MS = TEST_RUN_LIFETIME_HOURS * HOUR_MS;

/** What the candidate pages greet a test run with. Never emailed: the address cannot receive mail. */
export const TEST_RUN_NAME = "Test run";
export const TEST_RUN_EMAIL = "test-run@assessment.invalid";

/** A fresh test invite to `challenge` under the runner's name and email ("Test run" by default). Throws a ZodError for a challenge this app does not have. */
export function buildTestRun(challenge: Pick<Challenge, "id" | "deadlineDays"> & Partial<Pick<Challenge, "desktopEditors">>, now: Date, runner: { readonly name: string; readonly email: string } = { name: TEST_RUN_NAME, email: TEST_RUN_EMAIL }): Invite {
  const input = newInviteInputSchema.parse({ name: runner.name, email: runner.email, challengeId: challenge.id });
  return { ...buildInvite(input, challenge, now), isTest: true };
}

/** A test run made at least TEST_RUN_LIFETIME_HOURS ago. Candidate invites never expire this way. */
export function isExpiredTestRun(invite: Invite, now: Date): boolean {
  return invite.isTest && now.getTime() - Date.parse(invite.createdAt) >= TEST_RUN_LIFETIME_MS;
}
