"use server";

import { logError } from "../../../lib/log.ts";
import { clearLoginCodeCookie, clientAddress, loginCodeCookieValue } from "../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../lib/server/team-context.ts";
import { type EmailCodeAnswer, sendLoginEmailCode } from "../../../lib/team/email-codes.ts";
import { TEAM_MESSAGES, TeamError } from "../../../lib/team/errors.ts";
import type { FormState } from "../../../lib/team/forms.ts";
import { beginLoginSetup, confirmLoginSetup, finishLoginSetup } from "../../../lib/team/login-setup.ts";
import { qrMatrix, qrPath } from "../../../lib/team/qr.ts";
import { groupedKey } from "../../../lib/team/totp.ts";
import { loginEmailMail } from "./login-mail.ts";
import { loggedIn } from "./logged-in.ts";

/** The QR code's white border, in modules. */
const QR_QUIET_ZONE = 4;

type Failure = { readonly ok: false; readonly message: string };

/** A TeamError's sentence for the page; anything else logged and answered with the generic one. */
async function attempt<T>(label: string, work: () => Promise<T>): Promise<T | Failure> {
  try {
    return await work();
  } catch (error: unknown) {
    if (error instanceof TeamError) return { ok: false, message: error.message };
    logError(label, error);
    return { ok: false, message: TEAM_MESSAGES.unexpected };
  }
}

export type LoginSetupStart = { readonly ok: true; readonly setupKey: string; readonly qr: { readonly size: number; readonly path: string } } | Failure;
export type LoginSetupCodes = { readonly ok: true; readonly recoveryCodes: readonly string[] } | Failure;
export type EmailCodeResult = { readonly ok: true; readonly answer: EmailCodeAnswer } | Failure;

/** The set-up step of a login while two-factor is required: a new key for the app, as a QR code and as text. */
export async function beginLoginSetupAction(): Promise<LoginSetupStart> {
  return attempt("Begin two-factor at the login", async () => {
    const { secret, uri } = await beginLoginSetup(teamDeps(), await loginCodeCookieValue());
    const matrix = qrMatrix(uri);
    return { ok: true, setupKey: groupedKey(secret), qr: { size: matrix.length + QR_QUIET_ZONE * 2, path: qrPath(matrix, QR_QUIET_ZONE) } } as const;
  });
}

/** The first code from the app turns two-factor on; answers the recovery codes. The login finishes with "I saved them". */
export async function confirmLoginSetupAction(rawCode: unknown): Promise<LoginSetupCodes> {
  const code = typeof rawCode === "string" ? rawCode.replace(/\s/g, "") : "";
  if (!/^\d{6}$/.test(code)) return { ok: false, message: TEAM_MESSAGES.enrolCode };
  return attempt("Turn two-factor on at the login", async () => ({ ok: true, recoveryCodes: await confirmLoginSetup(teamDeps(), await loginCodeCookieValue(), code, await clientAddress()) }) as const);
}

/** "I saved them": now the login turns into a session (only if two-factor really is on). */
export async function finishLoginSetupAction(next: string): Promise<FormState> {
  const outcome = await attempt("Finish the login after two-factor set-up", async () => ({ ok: true, cookie: await finishLoginSetup(teamDeps(), await loginCodeCookieValue()) }) as const);
  if (!outcome.ok) return { error: outcome.message, step: "setup" };
  await clearLoginCodeCookie();
  return loggedIn(outcome.cookie, next);
}

/** "Email me a code" at the code step, only while email sending is on; the same answer whether or not it arrives. */
export async function sendLoginEmailCodeAction(): Promise<EmailCodeResult> {
  return attempt("Email a login code", async () => ({ ok: true, answer: await sendLoginEmailCode(teamDeps(), (await loginCodeCookieValue()) ?? "", await loginEmailMail()) }) as const);
}
