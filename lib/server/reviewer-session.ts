import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loadConfig } from "../config.ts";
import { isReviewerSession, loginPath, REVIEWER_COOKIE } from "./reviewer-auth.ts";

/** Whether this request carries a valid reviewer cookie. */
export async function hasReviewerSession(): Promise<boolean> {
  return isReviewerSession((await cookies()).get(REVIEWER_COOKIE)?.value, loadConfig().reviewerPassword);
}

/** For reviewer pages: sends anyone without a valid cookie to the login page, then back to `path`. */
export async function requireReviewer(path: string): Promise<void> {
  if (!(await hasReviewerSession())) redirect(loginPath(path));
}
