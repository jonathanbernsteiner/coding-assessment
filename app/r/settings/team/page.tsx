import type { Metadata } from "next";
import type { TeamRowData } from "../../../../components/team/team-rows.tsx";
import { TeamSettings } from "../../../../components/team/team-settings.tsx";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { formatDate } from "../../../../lib/format/dates.ts";
import { listPendingInvitations } from "../../../../lib/team/invitations.ts";
import { listTeam, type MemberView } from "../../../../lib/team/members.ts";
import { TEAM_PATH } from "../../../../lib/team/paths.ts";
import { canManageTeam } from "../../../../lib/team/schema.ts";
import { twoFactorRuleStatus } from "../../../../lib/team/two-factor-rule.ts";
import { isTeamMailReady } from "./mail.ts";
import "../../../../components/admin/ui/ui.css";
import "../../../../components/team/team.css";
import "../../../../components/team/security.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team" };

/** A member who set a password: the date they were added, and whether two-factor is on. */
const memberRow = (member: MemberView, hasTwoFactor: boolean): TeamRowData => ({ ...member, date: formatDate(member.createdAt), sortDate: member.createdAt, hasTwoFactor });

/** Settings > Team: the Members card for everyone, pending invitations under it; owners invite and manage, reviewers see. */
export default async function TeamPage() {
  const actor = await requireReviewer(TEAM_PATH);
  const deps = teamDeps();
  const [team, pending, withTwoFactor, rule] = await Promise.all([listTeam(deps), listPendingInvitations(deps), deps.store.twoFactor.listEnabled(), twoFactorRuleStatus(deps)]);
  const twoFactorOn = new Set(withTwoFactor);
  return (
    <TeamSettings
      members={team.filter((member) => !member.isPending).map((member) => memberRow(member, twoFactorOn.has(member.id)))}
      pending={pending.map((invitation) => ({ ...invitation, sent: formatDate(invitation.sentAt) }))}
      canManage={canManageTeam(actor)}
      selfId={actor.kind === "member" ? actor.member.id : null}
      isBreakGlass={actor.kind === "break-glass"}
      isMailReady={isTeamMailReady()}
      rule={rule}
    />
  );
}
