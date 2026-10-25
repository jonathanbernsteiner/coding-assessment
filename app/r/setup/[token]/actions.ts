"use server";

import { redirect } from "next/navigation";
import { logError } from "../../../../lib/log.ts";
import { LOGIN_PATH } from "../../../../lib/server/reviewer-auth.ts";
import { REVIEWER_LANDING } from "../../../../lib/server/reviewer-auth.ts";
import { setLoginCodeCookie, setSessionCookie } from "../../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { TEAM_MESSAGES, TeamError } from "../../../../lib/team/errors.ts";
import { firstIssue, type FormState, passwordFormSchema } from "../../../../lib/team/forms.ts";
import { type CompletedSetup, completeSetup } from "../../../../lib/team/setup-links.ts";

/** A sentence to show (a password too easy to guess, or the store failed, logged); null when the link no longer works. */
async function attemptSetup(token: string, password: string): Promise<CompletedSetup | null | { readonly problem: string }> {
  try {
    return await completeSetup(teamDeps(), token, password);
  } catch (error: unknown) {
    if (error instanceof TeamError) return { problem: error.message };
    logError("Set password", error);
    return { problem: TEAM_MESSAGES.unexpected };
  }
}

/** The setup page's form, with the link's token bound by the page. Logs the teammate in on success (after the code, with two-factor on). */
export async function setPasswordAction(token: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const form = passwordFormSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!form.success) return { error: firstIssue(form.error) };
  const done = await attemptSetup(token, form.data.password);
  if (done !== null && "problem" in done) return { error: done.problem };
  if (done === null) return { error: TEAM_MESSAGES.linkInvalid };
  if (done.login.kind === "code") {
    // Two-factor is on: the new password alone logs nobody in; the login page asks for the code.
    await setLoginCodeCookie(done.login.challenge);
    redirect(LOGIN_PATH);
  }
  await setSessionCookie(done.login.cookie);
  // Straight to where /r would send them: /r has no page, only a redirect (next.config.ts).
  redirect(REVIEWER_LANDING);
}
