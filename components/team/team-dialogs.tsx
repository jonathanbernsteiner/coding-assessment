"use client";

import { removeMemberAction, resetTwoFactorAction, revokeInvitationAction } from "../../app/r/settings/team/actions.ts";
import { ChangeRoleDialog } from "./change-role-dialog.tsx";
import { ConfirmDialog } from "../admin/ui/confirm-dialog.tsx";
import { InviteDialog } from "./invite-dialog.tsx";
import { LinkDialog, type ShownLink } from "./link-dialog.tsx";
import type { TeamRowData } from "./team-rows.tsx";
import { TWO_FACTOR_TEXT } from "./security-texts.ts";
import { TEAM_TEXT } from "./texts.ts";

type Person = { readonly id: string; readonly name: string };

export type OpenDialog =
  | { readonly kind: "invite" }
  | { readonly kind: "link"; readonly link: ShownLink }
  | { readonly kind: "role"; readonly member: TeamRowData }
  | { readonly kind: "remove"; readonly member: Person }
  | { readonly kind: "two-factor"; readonly member: Person }
  | { readonly kind: "revoke"; readonly invitation: Person }
  | null;

interface TeamDialogsProps {
  readonly open: OpenDialog;
  readonly isMailReady: boolean;
  readonly onOpen: (next: OpenDialog) => void;
  /** A line to show on the page after a change. */
  readonly onNotice: (text: string) => void;
}

/** Which dialog the Team page shows: Invite teammate, a link, Change role, Remove or Revoke. */
export function TeamDialogs({ open, isMailReady, onOpen, onNotice }: TeamDialogsProps) {
  const close = () => onOpen(null);
  const done = (text: string) => {
    onNotice(text);
    close();
  };
  if (open === null) return null;
  if (open.kind === "invite") {
    return (
      <InviteDialog
        isMailReady={isMailReady}
        onInvited={(result) => (result.delivery.method === "email" ? done(TEAM_TEXT.invitedByMail(result.email)) : onOpen({ kind: "link", link: { memberId: "", ...result } }))}
        onClose={close}
      />
    );
  }
  if (open.kind === "link") return <LinkDialog link={open.link} isMailReady={isMailReady} onClose={close} />;
  if (open.kind === "role") return <ChangeRoleDialog member={open.member} onDone={done} onClose={close} />;
  if (open.kind === "two-factor") {
    return <ConfirmDialog title={TWO_FACTOR_TEXT.resetTitle(open.member.name)} text={TWO_FACTOR_TEXT.resetText} action={TWO_FACTOR_TEXT.reset} run={() => resetTwoFactorAction(open.member.id)} onDone={done} onClose={close} />;
  }
  if (open.kind === "remove") {
    return <ConfirmDialog title={TEAM_TEXT.removeTitle(open.member.name)} text={TEAM_TEXT.removeText} action={TEAM_TEXT.remove} run={() => removeMemberAction(open.member.id)} onDone={done} onClose={close} />;
  }
  return <ConfirmDialog title={TEAM_TEXT.revokeTitle(open.invitation.name)} text={TEAM_TEXT.revokeText} action={TEAM_TEXT.revoke} run={() => revokeInvitationAction(open.invitation.id)} onDone={done} onClose={close} />;
}
