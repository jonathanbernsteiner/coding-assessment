"use server";

import { after } from "next/server";
import { loadConfig } from "../../../../lib/config.ts";
import { logError } from "../../../../lib/log.ts";
import { clientAddress } from "../../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { trustedRequestOrigin } from "../../../../lib/server/request-origin.ts";
import { TEAM_MESSAGES } from "../../../../lib/team/errors.ts";
import { forgotPasswordFormSchema, type FormState } from "../../../../lib/team/forms.ts";
import { type ResetAnswer, requestPasswordReset } from "../../../../lib/team/forgot-password.ts";
import { FORGOT_TEXT } from "../../../../components/team/security-texts.ts";
import { selfResetSender } from "./mail.ts";

const ANSWERS: Readonly<Record<ResetAnswer, (email: string) => FormState>> = {
  sent: (email) => ({ error: null, notice: FORGOT_TEXT.sent(email) }),
  "rate-limited": () => ({ error: TEAM_MESSAGES.rateLimited }),
  "mail-off": () => ({ error: null, notice: FORGOT_TEXT.mailOff }),
};

/** The work after the answer: a failure is logged, never shown (it would tell that the email exists). */
const deferLogged = (work: () => Promise<void>) =>
  after(async () => {
    try {
      await work();
    } catch (error: unknown) {
      logError("Forgot password: issue and email the reset link", error);
    }
  });

/** Forgot password: one answer whether or not the email belongs to a teammate (lib/team/forgot-password.ts). */
export async function requestResetAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = forgotPasswordFormSchema.safeParse({ email: formData.get("email") ?? "" });
  if (!form.success) return { error: form.error.issues[0]?.message ?? TEAM_MESSAGES.unexpected };
  try {
    const sender = await selfResetSender();
    const origin = await trustedRequestOrigin(loadConfig().appBaseUrl);
    const answer = await requestPasswordReset(teamDeps(), { email: form.data.email, address: await clientAddress() }, { ...sender, origin, defer: deferLogged });
    return ANSWERS[answer](form.data.email);
  } catch (error: unknown) {
    logError("Forgot password", error);
    return { error: TEAM_MESSAGES.unexpected };
  }
}
