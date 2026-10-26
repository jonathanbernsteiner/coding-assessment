"use server";

import { clientAddress, setSessionCookie } from "../../../../lib/server/reviewer-session.ts";
import { changePasswordFormSchema, firstIssue, profileFormSchema } from "../../../../lib/team/forms.ts";
import { changePassword, updateProfile } from "../../../../lib/team/profile.ts";
import { guardedTeam } from "../guarded.ts";
import { emailChangeMail } from "./email-change-mail.ts";
import { type Failure, failure } from "../../../../lib/server/action-failure.ts";

/** `pendingEmail`: the new login email waits for its confirmation link; until then `email` stays. */
export type ProfileResult = { readonly ok: true; readonly name: string; readonly email: string; readonly displayName: string | null; readonly pendingEmail: string | null } | Failure;
export type PasswordResult = { readonly ok: true } | Failure;

/**
 * Save on the Profile card: display name, first name, last name and the contact email, which is the
 * login email. A new one needs the current password and ends every other login; with email on it
 * waits for the new address to confirm it by link (lib/team/email-change.ts).
 */
export async function saveProfileAction(input: unknown): Promise<ProfileResult> {
  const form = profileFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guardedTeam("Save profile", async (deps, actor) => {
    const { member, emailChange } = await updateProfile(deps, actor, form.data, await clientAddress(), await emailChangeMail());
    if (emailChange?.kind === "changed") await setSessionCookie(emailChange.cookie);
    return { ok: true, name: member.name, email: member.email, displayName: member.displayName ?? null, pendingEmail: emailChange?.kind === "pending" ? emailChange.newEmail : null } as const;
  });
}

/** Change password: the current one checked (rate limited), the new one hashed with scrypt; this login continues, every other ends. */
export async function changePasswordAction(input: unknown): Promise<PasswordResult> {
  const form = changePasswordFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guardedTeam("Change password", async (deps, actor) => {
    const { cookie } = await changePassword(deps, actor, form.data.current, form.data.password, await clientAddress());
    await setSessionCookie(cookie);
    return { ok: true } as const;
  });
}
