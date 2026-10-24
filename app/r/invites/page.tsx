import { InviteBoard } from "../../../components/admin/invite-board.tsx";
import { boardOf, INVITES_PATH, ROLE_TITLE } from "../../../lib/admin/board.ts";
import { listedInvites } from "../../../lib/admin/find.ts";
import { ASSESSMENT } from "../../../lib/assessment.ts";
import { formatTimeLimit } from "../../../lib/invite/timer.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { requestOrigin } from "../../../lib/server/request-origin.ts";
import { REVIEWER_HOME } from "../../../lib/server/reviewer-auth.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import "../../chips.css";
import "./invites.css";

export const dynamic = "force-dynamic";

/** The company side: every invited candidate by stage, with Invite and the card menu. */
export default async function InvitesPage() {
  await requireReviewer(INVITES_PATH);
  const { config, deps, mail } = adminContext();
  const [invites, records, origin] = await Promise.all([listedInvites(deps.invites), deps.transcripts.list(), requestOrigin(config.appBaseUrl)]);
  return (
    <InviteBoard
      role={ROLE_TITLE}
      subtitle={`${ASSESSMENT.title} • ${formatTimeLimit(config.timeLimitMs)}`}
      board={boardOf(invites, records, deps.now(), origin)}
      isMailReady={mail.isReady}
      submissionsHref={REVIEWER_HOME}
    />
  );
}
