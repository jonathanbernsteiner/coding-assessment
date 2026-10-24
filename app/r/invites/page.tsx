import { InviteBoard } from "../../../components/admin/invite-board.tsx";
import { boardHeaderOf, boardOf, INVITES_PATH } from "../../../lib/admin/board.ts";
import { listedInvites } from "../../../lib/admin/find.ts";
import { challengeChoices } from "../../../lib/challenges/registry.ts";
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
  const header = boardHeaderOf(config.clocks);
  return (
    <InviteBoard
      role={header.role}
      subtitle={header.subtitle}
      board={boardOf(invites, records, deps.now(), origin)}
      isMailReady={mail.isReady}
      submissionsHref={REVIEWER_HOME}
      challenges={challengeChoices()}
    />
  );
}
