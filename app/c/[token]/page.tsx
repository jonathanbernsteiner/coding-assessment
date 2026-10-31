import { redirect } from "next/navigation";
import { AssessmentHeader } from "../../../components/assessment-header.tsx";
import { LiveCapture } from "../../../components/capture/live-capture.tsx";
import { EndRunButton } from "../../../components/end-run-button.tsx";
import { InviteScreen } from "../../../components/invite-screen.tsx";
import { SmallScreenNote } from "../../../components/small-screen-note.tsx";
import { walkthroughPath } from "../../../lib/assessment.ts";
import { challengeSetup } from "../../../lib/challenges/clocks.ts";
import { dashboardPath } from "../../../lib/dashboard/cards.ts";
import type { Invite } from "../../../lib/invite/schema.ts";
import { viewOf } from "../../../lib/invite/view.ts";
import { reviewIdFor } from "../../../lib/review/identity.ts";
import { reviewPath } from "../../../lib/review/tabs.ts";
import { clientSourceFor } from "../../../lib/editor-commands.ts";
import { appContext, loadInviteForPage } from "../../../lib/server/app-context.ts";
import { withdrawnOrNotFound } from "../../../lib/server/withdrawn-screen.ts";
import { currentOrganisation } from "../../../lib/server/organisation.ts";
import { requestOrigin } from "../../../lib/server/request-origin.ts";
import "../../start.css";

export const dynamic = "force-dynamic";
/** Boot and reset run as this page's server actions; from a snapshot they take seconds, without one minutes. */
export const maxDuration = 800;

interface CandidatePageProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * A test run shows its Live activity inside the
 * workspace card under the buttons, folded, from the first open of the workspace on, to the
 * team member trying it. A real candidate never gets it; the panel itself asks the reviewer login.
 */
function testRunCapture(invite: Invite) {
  const isOpened = "startedAt" in invite.state && invite.state.startedAt !== null;
  if (!invite.isTest || !isOpened) return null;
  const reviewId = reviewIdFor(invite.token);
  return <LiveCapture reviewId={reviewId} detailHref={reviewPath(reviewId, "timeline")} isClosedFirst />;
}

export default async function CandidatePage({ params }: CandidatePageProps) {
  const { token } = await params;
  const { deps, config } = appContext();
  const invite = await loadInviteForPage(deps, token);
  if (invite === null) return <div className="start-page">{await withdrawnOrNotFound(deps, token)}</div>;

  const now = deps.now();
  const view = viewOf(invite, now);
  if (view === "submitted") redirect(walkthroughPath(invite.token));
  const [stored, organisation] = await Promise.all([deps.challenges.get(invite.challengeId), currentOrganisation()]);
  const { challenge, timeLimitMs } = challengeSetup(stored, config.clocks);

  return (
    // The start pages in the app's look (app/start.css): the back link, the clock badge, the command lines.
    <div className="start-page">
      {view === "start" || view === "expired" ? null : <SmallScreenNote />}
      <AssessmentHeader title={challenge.title} company={organisation.companyName} deadlineIso={invite.deadline} timeLimitMs={timeLimitMs} backHref={dashboardPath(invite.token)} />
      <InviteScreen
        invite={invite}
        view={view}
        now={now}
        timeLimitMs={timeLimitMs}
        clientSource={clientSourceFor(await requestOrigin(config.appBaseUrl))}
        organisation={organisation}
        isBrowserOnly={!invite.desktopEditors}
        capture={testRunCapture(invite)}
      />
      {/* The button asks /r itself whether this viewer may end the run: the session cookie never comes to /c. */}
      {invite.isTest && view !== "expired" ? <EndRunButton token={invite.token} /> : null}
    </div>
  );
}
