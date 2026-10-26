import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "../../../components/admin/ui/card.tsx";
import { LoginForm } from "../../../components/team/login-form.tsx";
import { TEAM_TEXT } from "../../../components/team/texts.ts";
import { LOGIN_TITLES } from "../../../components/team/security-texts.ts";
import { safeNextPath } from "../../../lib/server/reviewer-auth.ts";
import { hasReviewerSession, loginCodeCookieValue } from "../../../lib/server/reviewer-session.ts";
import { teamDeps } from "../../../lib/server/team-context.ts";
import { loginOptions } from "../../../lib/team/break-glass.ts";
import { mailSetup } from "../../../lib/mail/setup.ts";
import { liveChallengeOf } from "../../../lib/team/login.ts";
import "../../../components/admin/ui/ui.css";
import "../../../components/team/team.css";
import "../../../components/team/security.css";

export const dynamic = "force-dynamic";

/** "Log in · Coding Assessment", or the step a login past its password is on. */
export async function generateMetadata(): Promise<Metadata> {
  const live = await liveChallengeOf(teamDeps(), await loginCodeCookieValue()).catch(() => null);
  return { title: LOGIN_TITLES[live?.step ?? "password"] };
}

interface LoginPageProps {
  readonly searchParams: Promise<{ next?: string }>;
}

/** The login in front of every page under /r: email and password (then the code, with two-factor on), or the shared password while no owner has one. */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const target = safeNextPath((await searchParams).next);
  if (await hasReviewerSession()) redirect(target);
  const deps = teamDeps();
  const [options, live] = await Promise.all([loginOptions(deps), liveChallengeOf(deps, await loginCodeCookieValue())]);
  if (!options.isBreakGlassOpen && !options.hasMemberLogins) {
    return (
      <Card className="team-auth-card" title={TEAM_TEXT.notSetUpTitle}>
        <p className="team-hint">{TEAM_TEXT.notSetUpText}</p>
      </Card>
    );
  }
  return <LoginForm next={target} isBreakGlassOpen={options.isBreakGlassOpen} openStep={live?.step ?? null} isMailReady={mailSetup().isReady} />;
}
