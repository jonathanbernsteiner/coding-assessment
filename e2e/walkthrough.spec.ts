/**
 * Invite to Done in Chromium with fake camera, microphone and screen, against a real
 * Vercel Sandbox: permissions check, boot, NOTES.md written in the sandbox, submit,
 * walkthrough intro, record (the browser IDE comes up) with all 4 questions (one reload in the middle), Done.
 * Then checks the stored chunks and per question offsets. Stops every sandbox it started.
 *
 *   pnpm test:e2e     (needs VERCEL_OIDC_TOKEN in .env.local)
 */
import { expect, type Page, test } from "@playwright/test";
import { hasStatus } from "../lib/invite/schema.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { writeAndCommitNotes } from "../scripts/e2e-checks.ts";
import { answerEarly, bootFromPage, expectQuestion, passPermissionsCheck, submitFromPage } from "./candidate-steps.ts";
import { ideKey } from "../lib/services/walkthrough-ide.ts";
import { stopWalkthroughIdes } from "../workspace/walkthrough-ide.ts";
import { e2eStores, runningSandboxId, stopSandboxes } from "./sandbox-helpers.ts";

const MINUTE_MS = 60_000;
const BOOT_TIMEOUT_MS = 8 * MINUTE_MS;
const SUBMIT_TIMEOUT_MS = 2 * MINUTE_MS;
const QUESTION_TIMEOUT_MS = 20_000;
const IDE_TIMEOUT_MS = 90_000;
const NOTES = "# Notes\n\nE2E: the search code exists twice.\n";

async function bootAndSubmit(page: Page, token: string, seen: string[]): Promise<void> {
  await bootFromPage(page, BOOT_TIMEOUT_MS);
  const sandboxId = await runningSandboxId(token);
  if (sandboxId === null) throw new Error("The booted invite holds no sandbox");
  seen.push(sandboxId);
  await writeAndCommitNotes(sandboxId, NOTES, "e2e notes");
  await submitFromPage(page);
  await page.waitForURL(`**/c/${token}/walkthrough`, { timeout: SUBMIT_TIMEOUT_MS });
}

/** Offset of a question's answer start as the server stored it; null until it arrived. */
async function storedAnswerStart(token: string, index: number): Promise<number | null> {
  const invite = await e2eStores().invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) return null;
  return invite.state.walkthrough?.questions.find((q) => q.index === index)?.answerStartedAtMs ?? null;
}

async function recordAllQuestions(page: Page, token: string): Promise<void> {
  const shareModal = page.getByRole("dialog", { name: "Share the whole screen" });
  await expect(shareModal).toBeVisible();
  await page.getByRole("button", { name: "Share whole screen" }).click();
  await page.getByRole("button", { name: "Begin recording" }).click();
  await expectQuestion(page, 1);
  await answerEarly(page);
  await expectQuestion(page, 2); // runs out of time
  await expectQuestion(page, 3);
  await expect(page.getByRole("button", { name: "Next ›" })).toBeVisible({ timeout: QUESTION_TIMEOUT_MS });
  await expect.poll(() => storedAnswerStart(token, 2)).not.toBeNull();

  await page.reload(); // mid answer: resumes at question 4, never restarts
  await expect(shareModal).toContainText("continue with question 4 of 4");
  await page.getByRole("button", { name: "Share whole screen" }).click();
  await expectQuestion(page, 4);
  await answerEarly(page, "Finish recording");
}

async function expectStoredWalkthrough(token: string): Promise<void> {
  const stores = e2eStores();
  const invite = await stores.invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "submitted")) throw new Error("Invite is not submitted");
  const { walkthrough } = invite.state;
  expect(walkthrough).toMatchObject({ status: "submitted", recordingDeletedAt: null });
  expect(walkthrough?.takes.map((take) => take.number)).toEqual([1, 2]);
  expect(walkthrough?.questions.map((q) => [q.index + 1, q.take, q.endReason])).toEqual([
    [1, 1, "next"],
    [2, 1, "time_up"],
    [3, 1, "interrupted"],
    [4, 2, "next"],
  ]);
  for (const question of walkthrough?.questions ?? []) {
    expect(question.answerStartedAtMs).toBeGreaterThanOrEqual(question.shownAtMs);
    if (question.endedAtMs !== null) expect(question.endedAtMs).toBeGreaterThan(question.answerStartedAtMs ?? 0);
  }

  const chunks = await stores.recordings.listChunks(token);
  for (const take of [1, 2]) {
    for (const track of ["screen", "camera"] as const) {
      const ofTrack = chunks.filter((chunk) => chunk.take === take && chunk.track === track);
      expect(ofTrack.length, `chunks of take ${take} ${track}`).toBeGreaterThan(0);
      expect(ofTrack.every((chunk) => chunk.bytes > 0)).toBe(true);
    }
  }
}

test("invite to walkthrough done, with a reload mid answer", async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  const stores = e2eStores();
  const invite = await createInvite({ invites: stores.invites, challenges: stores.challenges, now: () => new Date() }, { name: "E2E Candidate", email: "e2e@example.com" });
  const sandboxes: string[] = [];
  try {
    await page.goto(`/c/${invite.token}`);
    await passPermissionsCheck(page);
    await bootAndSubmit(page, invite.token, sandboxes);

    await expect(page.getByRole("heading", { name: "The video walkthrough" })).toBeVisible();
    await expect(page.getByRole("timer").filter({ hasText: "The next page opens in" })).toBeVisible();
    await page.waitForURL(`**/c/${invite.token}/record`);
    // The share modal is up first; the browser IDE with the submitted repo starts behind it.
    await expect(page.getByRole("dialog", { name: "Share the whole screen" })).toBeVisible();
    await expect(page.locator('iframe[title="Browser IDE"]')).toBeVisible({ timeout: IDE_TIMEOUT_MS });

    await recordAllQuestions(page, invite.token);
    await page.waitForURL(`**/c/${invite.token}/done`, { timeout: QUESTION_TIMEOUT_MS });
    await expect(page.getByText("All done")).toBeVisible();
    await expectStoredWalkthrough(invite.token);
  } finally {
    await stopWalkthroughIdes(ideKey(invite.token));
    const leftover = await runningSandboxId(invite.token);
    const statuses = await stopSandboxes(leftover === null ? sandboxes : [...sandboxes, leftover]);
    expect(statuses.every((status) => status === "stopped"), `sandbox statuses ${statuses.join(", ")}`).toBe(true);
  }
});
