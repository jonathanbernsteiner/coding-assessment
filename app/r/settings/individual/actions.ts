"use server";

import { clientAddress, setSessionCookie } from "../../../../lib/server/reviewer-session.ts";
import { changePasswordFormSchema, firstIssue, profileFormSchema } from "../../../../lib/team/forms.ts";
import { changePassword, updateProfile } from "../../../../lib/team/profile.ts";
import { type Failure, failure, guardedTeam } from "../guarded.ts";

export type ProfileResult = { readonly ok: true; readonly name: string; readonly email: string } | Failure;
export type PasswordResult = { readonly ok: true } | Failure;

/** Save on the Profile card: first name, last name and the contact email, which is the login email (a new one needs the current password). */
export async function saveProfileAction(input: unknown): Promise<ProfileResult> {
  const form = profileFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guardedTeam("Save profile", async (deps, actor) => {
    const member = await updateProfile(deps, actor, form.data, await clientAddress());
    return { ok: true, name: member.name, email: member.email } as const;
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
