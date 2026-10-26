"use client";

import type { PendingInvitation } from "../../lib/team/invitations.ts";
import { ROLE_LABELS } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Chip } from "../admin/ui/chip.tsx";
import { TEAM_TEXT } from "./texts.ts";

/** An invitation as the page hands it over: the sent date already formatted on the server. */
export interface PendingRow extends PendingInvitation {
  readonly sent: string;
}

interface PendingInvitationsProps {
  readonly invitations: readonly PendingRow[];
  /** Owners resend and revoke; reviewers see the list. */
  readonly canManage: boolean;
  readonly onResend: (invitation: PendingRow) => void;
  readonly onRevoke: (invitation: PendingRow) => void;
}

/** "Pending invitations" under the Members card: the full name, email, role, the sent date, Resend and Revoke. Nothing when there are none. */
export function PendingInvitations({ invitations, canManage, onResend, onRevoke }: PendingInvitationsProps) {
  if (invitations.length === 0) return null;
  return (
    <section className="team-pending" aria-label={TEAM_TEXT.pendingTitle}>
      <h2 className="dx-settings-heading">{TEAM_TEXT.pendingTitle}</h2>
      <ul className="team-pending-list">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="team-pending-row">
            <span className="team-person">
              <span className="team-name">{invitation.name}</span>
              <span className="ui-cell-sub">{invitation.email}</span>
            </span>
            <Chip tone="neutral">{ROLE_LABELS[invitation.role]}</Chip>
            <span className="team-pending-sent">{TEAM_TEXT.pendingSent(invitation.sent)}</span>
            {canManage ? (
              <span className="team-pending-actions">
                <Button size="sm" onClick={() => onResend(invitation)}>{TEAM_TEXT.resend}</Button>
                <Button size="sm" variant="ghost" onClick={() => onRevoke(invitation)}>{TEAM_TEXT.revoke}</Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
