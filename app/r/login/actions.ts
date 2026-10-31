"use server";

import { redirect } from "next/navigation";
import { logError } from "../../../lib/log.ts";
import { LOGIN_PATH } from "../../../lib/server/reviewer-auth.ts";
import { loggedIn } from "./logged-in.ts";
import { clearLoginCodeCookie, clearSessionCookie, clientAddress, loginCodeCookieValue, sessionCookieValue, setLoginCodeCookie } from "../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../lib/server/team-context.ts";
import { isBreakGlassOpen } from "../../../lib/team/break-glass.ts";
import { TEAM_MESSAGES } from "../../../lib/team/errors.ts";
import { type FormState, type LoginForm, loginCodeFormSchema, loginFormSchema } from "../../../lib/team/forms.ts";
import { type CodeOutcome, endLoginChallenge, logIn, logInWithCode, type LoginOutcome } from "../../../lib/team/login.ts";
import { endSession } from "../../../lib/team/session.ts";

const failed = (error: string): FormState => ({ error });

/** Null when the store failed; that is logged, and the form says to try again. */
async function attempt<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error: unknown) {
    logError(label, error);
    return null;
  }
}

/**
 * An empty field gets its own sentence on the page, not the browser's bubble; it says nothing
 * about any account. The email first, as the form reads: with both empty it said "Enter your password.".
 */
async function emptyFieldProblem(formData: FormData): Promise<string | null> {
  if (`${formData.get("email") ?? ""}`.trim() === "") {
    const isOpen = await attempt("Read the login options", async () => isBreakGlassOpen(teamDeps()));
    if (isOpen !== true) return TEAM_MESSAGES.loginEmptyEmail;
  }
  return `${formData.get("password") ?? ""}` === "" ? TEAM_MESSAGES.loginEmptyPassword : null;
}

export async function logInAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const empty = await emptyFieldProblem(formData);
  if (empty !== null) return failed(empty);
  const form = loginFormSchema.safeParse({ email: formData.get("email") ?? "", password: formData.get("password") });
  if (!form.success) return failed(TEAM_MESSAGES.loginFailed);
  const data: LoginForm = form.data;
  const outcome: LoginOutcome | null = await attempt("Log in", async () => logIn(teamDeps(), { ...data, address: await clientAddress() }));
  if (outcome === null) return failed(TEAM_MESSAGES.unexpected);
  if (outcome.ok) return loggedIn(outcome.cookie, formData.get("next"));
  if (outcome.reason === "code-needed") {
    await setLoginCodeCookie(outcome.challenge);
    return { error: null, step: outcome.step };
  }
  return failed(outcome.reason === "rate-limited" ? TEAM_MESSAGES.rateLimited : TEAM_MESSAGES.loginFailed);
}

const CODE_ERRORS: Readonly<Record<Exclude<CodeOutcome, { ok: true }>["reason"], string>> = {
  "wrong-code": TEAM_MESSAGES.wrongCode,
  "rate-limited": TEAM_MESSAGES.rateLimited,
  "code-locked": TEAM_MESSAGES.codeLocked,
  "setup-needed": TEAM_MESSAGES.setupNotDone,
  expired: TEAM_MESSAGES.codeExpired,
};

/** The code step: the challenge cookie and a code from the app (or a recovery code). */
export async function logInWithCodeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = loginCodeFormSchema.safeParse({ code: formData.get("code") ?? "" });
  if (!form.success) return { error: TEAM_MESSAGES.codeEmpty, step: "code" };
  const challenge = await loginCodeCookieValue();
  const outcome = await attempt("Log in with a code", async () => logInWithCode(teamDeps(), { challenge: challenge ?? "", code: form.data.code, address: await clientAddress() }));
  if (outcome === null) return { error: TEAM_MESSAGES.unexpected, step: "code" };
  if (!outcome.ok) {
    if (outcome.reason === "expired") await clearLoginCodeCookie();
    const step = outcome.reason === "setup-needed" ? ("setup" as const) : ("code" as const);
    return { error: CODE_ERRORS[outcome.reason], ...(outcome.reason === "expired" ? {} : { step }) };
  }
  await clearLoginCodeCookie();
  return loggedIn(outcome.cookie, formData.get("next"));
}

/** "Start over" on the code step: back to email and password. */
export async function startOverAction(): Promise<FormState> {
  await attempt("End a two-factor login", async () => endLoginChallenge(teamDeps(), await loginCodeCookieValue()));
  await clearLoginCodeCookie();
  return { error: null };
}

/** Ends the login and clears the cookie. A store failure is logged; the cookie goes either way. */
export async function logOutAction(): Promise<void> {
  try {
    await endSession(teamDeps(), await sessionCookieValue());
  } catch (error: unknown) {
    logError("Log out", error);
  }
  await clearSessionCookie();
  redirect(LOGIN_PATH);
}
