/** What the role page reads: the role's board, its withdrawn and uploaded candidates included. */
import { type Board, boardOf } from "../admin/board.ts";
import { boardInvites } from "../admin/find.ts";
import { invitesOfRole } from "../admin/role-board.ts";
import { verdictChipsOf } from "../admin/verdict-summary.ts";
import type { Role } from "../challenges/roles.ts";
import { decisionsByToken } from "../decisions/service.ts";
import { createStores } from "../storage/stores.ts";
import { adminContext } from "./admin-context.ts";
import { requestOrigin } from "./request-origin.ts";

export interface RolePageData {
  readonly board: Board;
  readonly isMailReady: boolean;
}

export async function rolePageData(role: Pick<Role, "title">): Promise<RolePageData> {
  const { config, deps, mail, verdicts } = adminContext();
  const { decisions } = createStores(config.storage);
  const [invites, records, allVerdicts, origin, challenges, decisionOf] = await Promise.all([boardInvites(deps.invites), deps.transcripts.list(), verdicts.list(), requestOrigin(config.appBaseUrl), deps.challenges.list(), decisionsByToken(decisions)]);
  const board = boardOf(invitesOfRole(invites, role, challenges), records, deps.now(), origin, verdictChipsOf(allVerdicts), challenges, mail.isReady, decisionOf);
  return { board, isMailReady: mail.isReady };
}
