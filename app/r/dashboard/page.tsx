import { QuickActions } from "../../../components/admin/dashboard/quick-actions.tsx";
import { RecentSubmissions } from "../../../components/admin/dashboard/recent-submissions.tsx";
import { RolesCard } from "../../../components/admin/dashboard/roles-card.tsx";
import { PageTop } from "../../../components/admin/page-top.tsx";
import { DASHBOARD_TEXT } from "../../../components/admin/texts.ts";
import { DASHBOARD_PATH, dashboardOf } from "../../../lib/admin/dashboard.ts";
import { listedInvites } from "../../../lib/admin/find.ts";
import { dateLineOf, greetingOf } from "../../../lib/admin/greeting.ts";
import { verdictChipsOf } from "../../../lib/admin/verdict-summary.ts";
import { CHALLENGES_PATH } from "../../../lib/challenges/catalog.ts";
import { inviteChoicesOf } from "../../../lib/challenges/invite-choices.ts";
import { firstNameOf } from "../../../lib/dashboard/cards.ts";
import { decisionsByToken } from "../../../lib/decisions/service.ts";
import { ROLES_PATH } from "../../../lib/challenges/roles.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import { SUBMISSIONS_PATH } from "../../../lib/submissions/params.ts";
import "./dashboard.css";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const actor = await requireReviewer(DASHBOARD_PATH);
  const { deps, mail, verdicts } = adminContext();
  const stores = reviewerStores();
  const [invites, records, allVerdicts, challenges, storedRoles, decisions] = await Promise.all([listedInvites(deps.invites), deps.transcripts.list(), verdicts.list(), stores.challenges.list(), stores.roles.list(), decisionsByToken(stores.decisions)]);
  const now = deps.now();
  const { roles, recent } = dashboardOf({ invites, records, now, verdicts: verdictChipsOf(allVerdicts), decisions, roles: storedRoles, challenges });
  const firstName = actor.kind === "member" ? firstNameOf(actor.member.name) : null;
  return (
    <div className="dx-page">
      <PageTop current={DASHBOARD_TEXT.title} isPageTitle={false} />
      <div className="dx-body dx-body--text dashboard">
        <header className="dash-greeting">
          <p className="dash-date">{dateLineOf(now)}</p>
          <h1>{greetingOf(now, firstName)}</h1>
        </header>
        <div className="dash-intro">
          <p className="dash-lead">{DASHBOARD_TEXT.lead}</p>
          <QuickActions challenges={inviteChoicesOf(challenges, storedRoles)} isMailReady={mail.isReady} submissionsHref={SUBMISSIONS_PATH} challengesHref={CHALLENGES_PATH} />
        </div>
        <RolesCard roles={roles} rolesHref={ROLES_PATH} />
        <RecentSubmissions rows={recent} pending={roles.reduce((total, role) => total + role.pending, 0)} submissionsHref={SUBMISSIONS_PATH} />
      </div>
    </div>
  );
}
