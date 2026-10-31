"use client";

import { useState, useTransition } from "react";
import { type LinkActionResult, passwordLinkAction, resendInvitationAction } from "../../app/r/settings/team/actions.ts";
import { TopbarActions } from "../admin/settings/topbar-actions.tsx";
import { Button } from "../admin/ui/button.tsx";
import { Card } from "../admin/ui/card.tsx";
import { CountPill } from "../admin/ui/count-pill.tsx";
import { EmptyState } from "../admin/ui/empty-state.tsx";
import { SearchInput } from "../admin/ui/search-input.tsx";
import { Table } from "../admin/ui/table.tsx";
import { type PendingRow, PendingInvitations } from "./pending-invitations.tsx";
import { type OpenDialog, TeamDialogs } from "./team-dialogs.tsx";
import { type RowAction, type TeamRowData, teamColumns, teamRow } from "./team-rows.tsx";
import { TEAM_TEXT } from "./texts.ts";
import { type RuleView, TwoFactorRule } from "./two-factor-rule.tsx";
import { matchesNameOrEmail } from "../../lib/admin/list-match.ts";

type Notice = { readonly isError: boolean; readonly text: string } | null;

interface TeamSettingsProps {
  readonly members: readonly TeamRowData[];
  readonly pending: readonly PendingRow[];
  readonly canManage: boolean;
  /** The logged-in member; null for the break-glass login. */
  readonly selfId: string | null;
  readonly isBreakGlass: boolean;
  /** Email set up: invitations go out by email, links can be emailed. */
  readonly isMailReady: boolean;
  /** "Require two-factor for everyone" (lib/team/two-factor-rule.ts). */
  readonly rule: RuleView;
}

/**
 * Settings > Team: h1 Team, the Members card with a count pill, the
 * search in its head and the table, pending invitations under it; Invite teammate at the right of the
 * topbar for owners; for owners also the one line "Require two-factor for everyone" at the end.
 */
export function TeamSettings({ members, pending, canManage, selfId, isBreakGlass, isMailReady, rule }: TeamSettingsProps) {
  const [open, setOpen] = useState<OpenDialog>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [query, setQuery] = useState("");
  const [, startLink] = useTransition();
  const showLink = (memberId: string, result: LinkActionResult) => {
    if (!result.ok) return setNotice({ isError: true, text: result.message });
    if (result.delivery.method === "email") return setNotice({ isError: false, text: TEAM_TEXT.emailedText(result.delivery.to) });
    setOpen({ kind: "link", link: { memberId, ...result } });
  };
  const onAction = (member: TeamRowData, action: RowAction) => {
    if (action === "remove") return setOpen({ kind: "remove", member });
    if (action === "role") return setOpen({ kind: "role", member });
    if (action === "two-factor") return setOpen({ kind: "two-factor", member });
    startLink(async () => showLink(member.id, await passwordLinkAction(member.id)));
  };
  const resend = (invitation: PendingRow) => startLink(async () => showLink(invitation.id, await resendInvitationAction(invitation.id)));
  const shown = members.filter((member) => matchesNameOrEmail(member, query));
  const empty = members.length === 0 ? <EmptyState title={TEAM_TEXT.emptyTitle} text={canManage ? TEAM_TEXT.emptyText : undefined} /> : <EmptyState title={TEAM_TEXT.noMatch} />;

  return (
    <div className="team-page">
      <h1 className="dx-settings-title">{TEAM_TEXT.teamTitle}</h1>
      {canManage ? (
        <TopbarActions>
          <Button variant="primary" size="sm" onClick={() => setOpen({ kind: "invite" })}>{TEAM_TEXT.inviteTeammate}</Button>
        </TopbarActions>
      ) : (
        <p className="settings-intro">{TEAM_TEXT.ownersOnly}</p>
      )}
      {isBreakGlass ? <p className="team-banner">{TEAM_TEXT.breakGlassNotice}</p> : null}
      {notice === null ? null : <p role={notice.isError ? "alert" : "status"} className={notice.isError ? "error" : "team-notice"}>{notice.text}</p>}
      <Card title={TEAM_TEXT.members} badge={<CountPill count={members.length} title={TEAM_TEXT.membersCount(members.length)} />} actions={<SearchInput label={TEAM_TEXT.searchLabel} placeholder={TEAM_TEXT.search} value={query} onSearch={setQuery} />} padding="none" label={TEAM_TEXT.members}>
        <Table
          label={TEAM_TEXT.members}
          columns={teamColumns(canManage)}
          rows={shown.map((member) => teamRow(member, { canManage, selfId, onAction }))}
          initialSort={{ columnId: "user", direction: "ascending" }}
          empty={empty}
        />
      </Card>
      <PendingInvitations invitations={pending} canManage={canManage} onResend={resend} onRevoke={(invitation) => setOpen({ kind: "revoke", invitation })} />
      {canManage ? <TwoFactorRule rule={rule} onNotice={(text, isError) => setNotice({ isError, text })} /> : null}
      <TeamDialogs open={open} isMailReady={isMailReady} onOpen={setOpen} onNotice={(text) => setNotice({ isError: false, text })} />
    </div>
  );
}
