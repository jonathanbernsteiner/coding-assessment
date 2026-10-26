/** What a candidate does in the browser, shared by the local and the Preview end to end runs. */
import { expect, type Page } from "@playwright/test";
import { DEFAULT_CHALLENGE_ID, seedOf } from "../lib/challenges/registry.ts";

/** The end to end runs take the default challenge. */
export const QUESTION_COUNT = seedOf(DEFAULT_CHALLENGE_ID).questions.length;

const QUESTION_TIMEOUT_MS = 20_000;
const CONFIRM_TIMEOUT_MS = 2_000;

export async function expectQuestion(page: Page, number: number): Promise<void> {
  await expect(page.getByText(`Question ${number} of ${QUESTION_COUNT}`, { exact: true })).toBeVisible({
    timeout: QUESTION_TIMEOUT_MS,
  });
}

/** Waits for the answer phase of the question on screen, then moves on early (Next in the confirm when it asks). */
export async function answerEarly(page: Page, buttonName: string = "Next ›"): Promise<void> {
  await page.getByRole("button", { name: buttonName, exact: true }).click({ timeout: QUESTION_TIMEOUT_MS });
  const confirm = page.getByRole("alertdialog", { name: "Finish this answer?" });
  const asked = await confirm.waitFor({ timeout: CONFIRM_TIMEOUT_MS }).then(() => true, () => false);
  if (asked) await confirm.getByRole("button", { name: "Next", exact: true }).click();
}

/** The permissions card once it knows what the browser already allows (it is aria-busy until then). */
export const settledPermissionsCard = (page: Page) => page.locator('section[aria-busy="false"]').filter({ has: page.getByRole("heading", { name: "Permissions check" }) });

/**
 * Camera and microphone first: Ready at once when the browser context allows them already,
 * else through the button. Then screen sharing, then Continue.
 */
export async function passPermissionsCheck(page: Page): Promise<void> {
  await expect(settledPermissionsCard(page)).toBeVisible();
  const camera = page.getByRole("button", { name: "Allow camera and microphone" });
  if (await camera.isVisible()) {
    await expect(page.getByText("Access required")).toHaveCount(3);
    await camera.click();
  }
  await expect(page.getByText("Ready", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("combobox", { name: "Microphone" })).toBeVisible();
  await page.getByRole("button", { name: "Test screen sharing" }).click();
  await expect(page.getByText("Ready", { exact: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Ticks the disclosure and boots the workspace; resolves once the workspace is ready. */
export async function bootFromPage(page: Page, timeoutMs: number): Promise<void> {
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Start workspace" }).click();
  await expect(page.getByText("The workspace is up")).toBeVisible({ timeout: timeoutMs });
}

const HTTP_SEE_OTHER = 303;
const HTTP_OK = 200;
/** The open page sends the tab on to the editor by a meta refresh (lib/server/open-workspace.ts). */
const META_REFRESH_URL = /<meta http-equiv="refresh" content="0;url=([^"]+)">/u;

/**
 * Enters the workspace the way "Open workspace" does (a POST to the app's open route, which starts
 * the clock, then the open page), without loading the editor. Returns the browser editor's URL the
 * open page sends the tab to.
 */
export async function enterWorkspace(page: Page): Promise<string> {
  const openUrl = new URL(`${new URL(page.url()).pathname}/open`, page.url()).toString();
  const posted = await page.request.post(openUrl, { maxRedirects: 0, headers: { origin: new URL(openUrl).origin } });
  if (posted.status() !== HTTP_SEE_OTHER || posted.headers().location !== openUrl) {
    throw new Error(`Opening the workspace answered ${posted.status()} to ${posted.headers().location ?? "nowhere"}`);
  }
  const opened = await page.request.get(openUrl, { maxRedirects: 0 });
  const location = META_REFRESH_URL.exec(opened.status() === HTTP_OK ? await opened.text() : "")?.[1]?.replaceAll("&amp;", "&") ?? "";
  if (!location.startsWith("https://")) throw new Error(`The open page answered ${opened.status()} without the editor's URL`);
  await page.reload();
  return location;
}

/** Submit assessment, then OK in the "Submit?" confirm. */
export async function submitFromPage(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Submit assessment" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Submit?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "OK", exact: true }).click();
}
