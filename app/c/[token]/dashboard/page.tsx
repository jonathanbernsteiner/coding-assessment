import { CandidateDashboard } from "../../../../components/dashboard/candidate-dashboard.tsx";
import { dashboardOf, dashboardTabOf, firstNameOf, tabOf } from "../../../../lib/dashboard/cards.ts";
import { appContext, loadInviteForPage } from "../../../../lib/server/app-context.ts";
import { withdrawnOrNotFound } from "../../../../lib/server/withdrawn-screen.ts";
import { currentOrganisation } from "../../../../lib/server/organisation.ts";
import "./dashboard.css";

export const dynamic = "force-dynamic";

interface DashboardPageProps {
  readonly params: Promise<{ token: string }>;
  readonly searchParams: Promise<{ tab?: string }>;
}

/**
 * Every assessment invited to this link's email. The link is the proof of who it is; no login.
 * Opens on the tab of the link's own assessment, so Back to dashboard shows the one just submitted.
 */
export default async function DashboardPage({ params, searchParams }: DashboardPageProps) {
  const { deps, config } = appContext();
  const { token } = await params;
  const invite = await loadInviteForPage(deps, token);
  if (invite === null) return <div className="start-page">{await withdrawnOrNotFound(deps, token)}</div>;
  const [{ tab }, invites, challenges, organisation] = await Promise.all([searchParams, deps.invites.listByEmail(invite.email), deps.challenges.list(), currentOrganisation()]);
  const now = deps.now();
  return (
    <CandidateDashboard
      token={invite.token}
      firstName={firstNameOf(invite.name)}
      tab={dashboardTabOf(tab, tabOf(invite, now))}
      dashboard={dashboardOf(invites, challenges, config.clocks, now, organisation.companyName)}
    />
  );
}
