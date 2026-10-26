"use server";

import { loadConfig } from "../../../../lib/config.ts";
import { requestOrigin } from "../../../../lib/server/request-origin.ts";
import { addMemberFormSchema, firstIssue, memberIdFormSchema, roleFormSchema } from "../../../../lib/team/forms.ts";
import { resendInvitation, revokeInvitation } from "../../../../lib/team/invitations.ts";
import type { LinkDelivery } from "../../../../lib/team/link-delivery.ts";
import { addMember, changeRole, type LinkResult, removeMember, sendPasswordLink } from "../../../../lib/team/members.ts";
import { TEAM_MESSAGES } from "../../../../lib/team/errors.ts";
import { type LinkPurpose, ROLE_LABELS } from "../../../../lib/team/schema.ts";
import { resetTwoFactorFor } from "../../../../lib/team/two-factor.ts";
import { TWO_FACTOR_TEXT } from "../../../../components/team/security-texts.ts";
import { guardedTeam } from "../guarded.ts";
import { invitationSender, resetSender } from "./mail.ts";
import { type Failure, failure } from "../../../../lib/server/action-failure.ts";

/** A role change, removal or revocation: a line to show, or why not. */
export type TeamResult = { readonly ok: true; readonly message: string } | Failure;

/** An invitation or a reset: how the link reached them (emailed, or shown here to copy). */
export type LinkActionResult = { readonly ok: true; readonly name: string; readonly email: string; readonly purpose: LinkPurpose; readonly delivery: LinkDelivery } | Failure;

/** The hosted app, a preview deployment or localhost. */
const linkOrigin = () => requestOrigin(loadConfig().appBaseUrl);

const linkResult = ({ member, purpose, delivery }: LinkResult) => ({ ok: true, name: member.name, email: member.email, purpose, delivery }) as const;

const parseId = (rawId: unknown) => memberIdFormSchema.safeParse(rawId);

/** Invite teammate: the member without a password, a 48 hour setup link, emailed when email is set up. */
export async function inviteMemberAction(input: unknown): Promise<LinkActionResult> {
  const form = addMemberFormSchema.safeParse(input);
  if (!form.success) return failure(firstIssue(form.error));
  return guardedTeam("Invite teammate", async (deps, actor) => linkResult(await addMember(deps, actor, form.data, await linkOrigin(), await invitationSender(actor, true))));
}

/** Resend on a pending invitation: a new link (the older one stops working), emailed or shown to copy. */
export async function resendInvitationAction(rawId: unknown): Promise<LinkActionResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  return guardedTeam("Resend invitation", async (deps, actor) => linkResult(await resendInvitation(deps, actor, id.data, await linkOrigin(), await invitationSender(actor, true))));
}

export async function revokeInvitationAction(rawId: unknown): Promise<TeamResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  return guardedTeam("Revoke invitation", async (deps, actor) => {
    const member = await revokeInvitation(deps, actor, id.data);
    return { ok: true, message: `The invitation for ${member.name} was revoked.` } as const;
  });
}

/** Reset password: a one-time link shown to copy; with `email` true it goes out by email instead (a fresh link each time). */
export async function passwordLinkAction(rawId: unknown, email: boolean = false): Promise<LinkActionResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  return guardedTeam("Password link", async (deps, actor) => linkResult(await sendPasswordLink(deps, actor, id.data, await linkOrigin(), await resetSender(actor, email))));
}

export async function changeRoleAction(rawId: unknown, rawRole: unknown): Promise<TeamResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  const role = roleFormSchema.safeParse(rawRole);
  if (!role.success) return failure(firstIssue(role.error));
  return guardedTeam("Change role", async (deps, actor) => {
    const member = await changeRole(deps, actor, id.data, role.data);
    return { ok: true, message: `${member.name} is now ${ROLE_LABELS[member.role]}.` } as const;
  });
}

export async function removeMemberAction(rawId: unknown): Promise<TeamResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  return guardedTeam("Remove teammate", async (deps, actor) => {
    const member = await removeMember(deps, actor, id.data);
    return { ok: true, message: `${member.name} was removed.` } as const;
  });
}

/** Reset two-factor: app and recovery codes off, their logins end. */
export async function resetTwoFactorAction(rawId: unknown): Promise<TeamResult> {
  const id = parseId(rawId);
  if (!id.success) return failure(TEAM_MESSAGES.notFound);
  return guardedTeam("Reset two-factor", async (deps, actor) => {
    const member = await resetTwoFactorFor(deps, actor, id.data);
    return { ok: true, message: TWO_FACTOR_TEXT.resetDone(member.name) } as const;
  });
}
