/** Logs a browser page in to the reviewer pages with the first login that works (e2e/reviewer-logins.ts). */
import type { Page } from "@playwright/test";
import type { ReviewerLogin } from "./reviewer-logins.ts";

const LOGIN_PATH = "/r/login";
const ANSWER_TIMEOUT_MS = 30_000;

const isLoginPage = (page: Page) => new URL(page.url()).pathname.startsWith(LOGIN_PATH);

/** The shared password needs an empty email, which the form only allows while no owner has a password. */
async function canTry(page: Page, login: ReviewerLogin): Promise<boolean> {
  if (login.email !== null) return true;
  return (await page.locator('input[name="email"]').getAttribute("required")) === null;
}

/** One attempt: true when the page left the login, false when the form answered with an error. */
async function tryLogin(page: Page, login: ReviewerLogin): Promise<boolean> {
  await page.locator('input[name="email"]').fill(login.email ?? "");
  await page.locator('input[name="password"]').fill(login.password);
  await page.locator('button[type="submit"]').click();
  const left = page.waitForURL((url) => !url.pathname.startsWith(LOGIN_PATH), { timeout: ANSWER_TIMEOUT_MS }).then(() => true);
  // The form's own message; Next.js keeps a route announcer with role="alert" on every page.
  const refused = page.locator("form [role='alert']").waitFor({ state: "visible", timeout: ANSWER_TIMEOUT_MS }).then(() => false);
  return Promise.race([left, refused]);
}

export interface SignedIn {
  /** The login that worked, or null when the page already had a session. */
  readonly login: ReviewerLogin | null;
}

/**
 * Opens `path`; when it lands on the login, tries each login in order until one gets through.
 * Throws naming the logins tried (never their passwords) when none does.
 */
export async function signInReviewer(page: Page, logins: readonly ReviewerLogin[], path: string = "/r/dashboard"): Promise<SignedIn> {
  await page.goto(path);
  if (!isLoginPage(page)) return { login: null };
  const loginUrl = page.url();
  for (const [index, login] of logins.entries()) {
    // A fresh form for every attempt, so an earlier attempt's error is not read as this one's.
    if (index > 0) await page.goto(loginUrl);
    if ((await canTry(page, login)) && (await tryLogin(page, login))) return { login };
  }
  throw new Error(`No reviewer login got through (tried: ${logins.map((login) => login.label).join(", ")})`);
}
