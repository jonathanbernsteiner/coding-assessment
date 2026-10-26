import type { Metadata } from "next";
import { ButtonLink } from "../../../../components/admin/ui/button.tsx";
import { Card } from "../../../../components/admin/ui/card.tsx";
import { ForgotForm } from "../../../../components/team/forgot-form.tsx";
import { FORGOT_TEXT, LOGIN_TITLES } from "../../../../components/team/security-texts.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { LOGIN_PATH } from "../../../../lib/server/reviewer-auth.ts";
import "../../../../components/admin/ui/ui.css";
import "../../../../components/team/team.css";
import "../../../../components/team/security.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: LOGIN_TITLES.forgot };

/** Forgot password (no login needed): the form when email is set up; otherwise who to ask. Says nothing about any account. */
export default function ForgotPasswordPage() {
  if (!mailSetup().isReady) {
    return (
      <Card className="team-auth-card" title={FORGOT_TEXT.title}>
        <p className="team-hint">{FORGOT_TEXT.mailOff}</p>
        <ButtonLink href={LOGIN_PATH}>{FORGOT_TEXT.backToLogin}</ButtonLink>
      </Card>
    );
  }
  return <ForgotForm />;
}
