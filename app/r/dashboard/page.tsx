import type { Metadata } from "next";
import { InviteButton } from "../../../components/admin/invite/invite-button.tsx";
import { RecentSubmissions } from "../../../components/admin/dashboard/recent-submissions.tsx";
import { Shortcuts } from "../../../components/admin/dashboard/shortcuts.tsx";
import { PageTop } from "../../../components/admin/page-top.tsx";
import { DASHBOARD_TEXT } from "../../../components/admin/texts.ts";
import { DASHBOARD_PATH, dashboardOf } from "../../../lib/admin/dashboard.ts";
import { listedInvites } from "../../../lib/admin/find.ts";
import { dateLineOf, greetingOf } from "../../../lib/admin/greeting.ts";
import { firstNameOf } from "../../../lib/dashboard/cards.ts";
import { decisionsByToken } from "../../../lib/decisions/service.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { loadInviteSetup } from "../../../lib/server/invite-setup.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import "./dashboard.css";

export const dynamic = "force-dynamic";

/** "Dashboard · Coding Assessment" in the browser tab. */
export const metadata: Metadata = { title: DASHBOARD_TEXT.title };

/** The admin home in the app's look: Invite at the top right like every page's, the date line, the greeting, the shortcuts (Invite, Submissions, Assessments, Roles), and what is waiting: the newest submissions with their status. */
export default async function DashboardPage() {
  const actor = await requireReviewer(DASHBOARD_PATH);
  const { deps } = adminContext();
  const stores = reviewerStores();
  // The Invite shortcut offers the live assessments of open roles (lib/challenges/invite-choices.ts).
  const [invites, challenges, decisions, inviteSetup] = await Promise.all([listedInvites(deps.invites), stores.challenges.list(), decisionsByToken(stores.decisions), loadInviteSetup()]);
  const now = deps.now();
  const { recent, reviewPending } = dashboardOf({ invites, now, decisions, challenges });
  const firstName = actor.kind === "member" ? firstNameOf(actor.member.name) : null;
  return (
    <div className="dx-page">
      <PageTop current={DASHBOARD_TEXT.title} isPageTitle={false} actions={<InviteButton {...inviteSetup} />} />
      <div className="dx-body dx-body--text dashboard">
        <header className="dash-greeting">
          <p className="dash-date">{dateLineOf(now)}</p>
          <h1>{greetingOf(now, firstName)}</h1>
        </header>
        {/* The shortcuts to every page and Invite under the greeting, then what waits for a review: one block like the product's home */}
        <Shortcuts {...inviteSetup} />
        <RecentSubmissions rows={recent} reviewPending={reviewPending} />
      </div>
    </div>
  );
}
