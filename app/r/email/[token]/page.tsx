import type { Metadata } from "next";
import { ButtonLink } from "../../../../components/admin/ui/button.tsx";
import { Card } from "../../../../components/admin/ui/card.tsx";
import { EmailConfirmForm } from "../../../../components/team/email-confirm-form.tsx";
import { EMAIL_CHANGE_TEXT } from "../../../../components/team/security-texts.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { LOGIN_PATH } from "../../../../lib/team/auth-paths.ts";
import { openEmailChange } from "../../../../lib/team/email-change.ts";
import { confirmEmailAction } from "./actions.ts";
import "../../../../components/admin/ui/ui.css";
import "../../../../components/team/team.css";
import "../../../../components/team/security.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: EMAIL_CHANGE_TEXT.title };

interface EmailChangePageProps {
  readonly params: Promise<{ token: string }>;
}

/** Where the new address's confirmation link lands. Opening it changes nothing (mail scanners open links); the button does. */
export default async function EmailChangePage({ params }: EmailChangePageProps) {
  const { token } = await params;
  const change = await openEmailChange(teamDeps(), token);
  if (change === null) {
    return (
      <Card className="team-auth-card" title={EMAIL_CHANGE_TEXT.goneTitle}>
        <p className="team-hint">{EMAIL_CHANGE_TEXT.gone}</p>
        <ButtonLink href={LOGIN_PATH}>{EMAIL_CHANGE_TEXT.toLogin}</ButtonLink>
      </Card>
    );
  }
  return <EmailConfirmForm action={confirmEmailAction.bind(null, token)} newEmail={change.newEmail} />;
}
