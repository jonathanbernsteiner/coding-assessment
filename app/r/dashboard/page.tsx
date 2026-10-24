import { QuickActions } from "../../../components/admin/dashboard/quick-actions.tsx";
import { RecentSubmissions } from "../../../components/admin/dashboard/recent-submissions.tsx";
import { RolesCard } from "../../../components/admin/dashboard/roles-card.tsx";
import { DASHBOARD_TEXT } from "../../../components/admin/texts.ts";
import { DASHBOARD_PATH, dashboardOf } from "../../../lib/admin/dashboard.ts";
import { listedInvites } from "../../../lib/admin/find.ts";
import { verdictChipsOf } from "../../../lib/admin/verdict-summary.ts";
import { ADMIN_NAV } from "../../../lib/admin/nav.ts";
import { COMPANY } from "../../../lib/assessment.ts";
import { challengeChoices } from "../../../lib/challenges/registry.ts";
import { firstNameOf } from "../../../lib/dashboard/cards.ts";
import { ROLES_PATH } from "../../../lib/challenges/roles.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { REVIEWER_HOME } from "../../../lib/server/reviewer-auth.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import "./dashboard.css";

export const dynamic = "force-dynamic";

const navHref = (id: string) => ADMIN_NAV.find((item) => item.id === id)?.href ?? null;

/** The admin home: shortcuts, every role's funnel and the newest submissions. */
export default async function DashboardPage() {
  const actor = await requireReviewer(DASHBOARD_PATH);
  const { deps, mail, verdicts } = adminContext();
  const [invites, records, allVerdicts] = await Promise.all([listedInvites(deps.invites), deps.transcripts.list(), verdicts.list()]);
  const { roles, recent } = dashboardOf({ invites, records, now: deps.now(), verdicts: verdictChipsOf(allVerdicts) });
  const submissionsHref = navHref("submissions") ?? REVIEWER_HOME;
  return (
    <div className="dashboard">
      <header className="dash-hero">
        <h1>{COMPANY}</h1>
        <p>{DASHBOARD_TEXT.welcome(actor.kind === "member" ? firstNameOf(actor.member.name) : null)}</p>
      </header>
      <QuickActions challenges={challengeChoices()} isMailReady={mail.isReady} challengesHref={navHref("challenges")} rolesHref={ROLES_PATH} />
      <div className="dash-grid">
        <RolesCard roles={roles} rolesHref={ROLES_PATH} />
        <RecentSubmissions rows={recent} pending={roles.reduce((total, role) => total + role.pending, 0)} submissionsHref={submissionsHref} />
      </div>
    </div>
  );
}
