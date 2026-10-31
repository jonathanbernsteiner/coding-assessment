import type { Metadata } from "next";
import { IndividualSettings } from "../../../../components/settings/individual-settings.tsx";
import { TEAM_TEXT } from "../../../../components/team/texts.ts";
import { settingsPath } from "../../../../lib/admin/settings.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { twoFactorStatus } from "../../../../lib/team/two-factor.ts";
import { splitName } from "../../../../lib/team/profile.ts";
import { logOutAction } from "../../login/actions.ts";
import "../../../../components/team/team.css";
import "../../../../components/team/security.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Individual" };

/** Settings > Individual: the Profile card and the Security card. The shared login has no profile to edit. */
export default async function IndividualSettingsPage() {
  const actor = await requireReviewer(settingsPath("individual"));
  const member = actor.kind === "member" ? actor.member : null;
  const profile = member === null ? { ...splitName(TEAM_TEXT.breakGlassName), email: "", displayName: null } : { ...splitName(member.name), email: member.email, displayName: member.displayName ?? null };
  const twoFactor = member === null ? null : await twoFactorStatus(teamDeps(), member.id);
  return <IndividualSettings profile={profile} isBreakGlass={member === null} twoFactor={twoFactor} onLogOut={logOutAction} />;
}
