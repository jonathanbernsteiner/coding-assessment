"use server";

import { type ExtendForm, extendFormSchema, firstIssue, inviteFormSchema } from "../../../lib/admin/forms.ts";
import { ADMIN_MESSAGES } from "../../../lib/admin/errors.ts";
import { inviteCandidate } from "../../../lib/admin/invite-candidate.ts";
import { extendDeadline, removeCandidate, resendInvitation } from "../../../lib/admin/manage.ts";
import { formatDeadline } from "../../../lib/invite/deadline.ts";
import { type AdminResult, guarded, originOf, tokenOf } from "./guarded.ts";
import { failure } from "../../../lib/server/action-failure.ts";

export type { AdminResult };

export type InviteResult =
  | { readonly ok: true; readonly name: string; readonly email: string; readonly link: string; readonly isEmailed: boolean; readonly notice: string | null }
  | { readonly ok: false; readonly message: string };

export async function inviteAction(input: unknown): Promise<InviteResult> {
  const form = inviteFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guarded("Invite candidate", async (context) => {
    const outcome = await inviteCandidate(context.deps, form.data, await originOf(context));
    const { name, email } = outcome.invite;
    return { ok: true, name, email, link: outcome.link, isEmailed: outcome.isEmailed, notice: outcome.notice } as const;
  });
}

export async function resendAction(rawToken: unknown): Promise<AdminResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Resend email", async (context) => {
    const invite = await resendInvitation(context.deps, token, await originOf(context));
    return { ok: true, message: `Email sent. Re-sent to ${invite.email}.` } as const;
  });
}

export async function extendAction(rawToken: unknown, input: unknown): Promise<AdminResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  const form = extendFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  const valid: ExtendForm = form.data;
  return guarded("Extend deadline", async (context) => {
    const { invite, isNotified } = await extendDeadline(context.deps, token, valid, await originOf(context));
    const deadline = formatDeadline(new Date(invite.deadline));
    return { ok: true, message: `Deadline extended. ${invite.name}'s deadline is now ${deadline}${isNotified ? " and they've been notified" : ""}.` } as const;
  });
}

export async function removeAction(rawToken: unknown): Promise<AdminResult> {
  const token = tokenOf(rawToken);
  if (token === null) return failure(ADMIN_MESSAGES.notFound);
  return guarded("Remove candidate", async (context) => {
    const invite = await removeCandidate(context.deps, token);
    return { ok: true, message: `${invite.name} was removed.` } as const;
  });
}
