import type { Metadata } from "next";
import { ButtonLink } from "../../../../components/admin/ui/button.tsx";
import { Card } from "../../../../components/admin/ui/card.tsx";
import { SetupForm } from "../../../../components/team/setup-form.tsx";
import { TEAM_TEXT } from "../../../../components/team/texts.ts";
import { LOGIN_PATH } from "../../../../lib/server/reviewer-auth.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { TEAM_MESSAGES } from "../../../../lib/team/errors.ts";
import { openLink } from "../../../../lib/team/setup-links.ts";
import { setPasswordAction } from "./actions.ts";
import "../../../../components/admin/ui/ui.css";
import "../../../../components/team/team.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set your password" };

interface SetupPageProps {
  readonly params: Promise<{ token: string }>;
}

/** Where a setup or reset link lands. Opening it changes nothing; only saving a password uses it up. */
export default async function SetupPage({ params }: SetupPageProps) {
  const { token } = await params;
  const link = await openLink(teamDeps(), token);
  if (link === null) {
    return (
      <Card className="team-auth-card" title={TEAM_TEXT.linkGoneTitle}>
        <p className="team-hint">{TEAM_MESSAGES.linkInvalid}</p>
        <ButtonLink href={LOGIN_PATH}>{TEAM_TEXT.toLogin}</ButtonLink>
      </Card>
    );
  }
  const { member, purpose } = link;
  return <SetupForm action={setPasswordAction.bind(null, token)} name={member.name} email={member.email} purpose={purpose} />;
}
