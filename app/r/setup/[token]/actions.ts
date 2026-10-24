"use server";

import { redirect } from "next/navigation";
import { logError } from "../../../../lib/log.ts";
import { REVIEWER_HOME } from "../../../../lib/server/reviewer-auth.ts";
import { setSessionCookie } from "../../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { TEAM_MESSAGES } from "../../../../lib/team/errors.ts";
import { firstIssue, type FormState, passwordFormSchema } from "../../../../lib/team/forms.ts";
import { type CompletedSetup, completeSetup } from "../../../../lib/team/setup-links.ts";

/** "error" when the store failed (logged); null when the link no longer works. */
async function attemptSetup(token: string, password: string): Promise<CompletedSetup | null | "error"> {
  try {
    return await completeSetup(teamDeps(), token, password);
  } catch (error: unknown) {
    logError("Set password", error);
    return "error";
  }
}

/** The setup page's form, with the link's token bound by the page. Logs the teammate in on success. */
export async function setPasswordAction(token: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const form = passwordFormSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!form.success) return { error: firstIssue(form.error) };
  const done = await attemptSetup(token, form.data.password);
  if (done === "error") return { error: TEAM_MESSAGES.unexpected };
  if (done === null) return { error: TEAM_MESSAGES.linkInvalid };
  await setSessionCookie(done.cookie);
  redirect(REVIEWER_HOME);
}
