/** What the role page reads: the role's board, its withdrawn and uploaded candidates included, with the board's links. */
import { type Board, boardOf } from "../admin/board.ts";
import { withBoardLinks } from "../admin/board-links.ts";
import { boardInvites } from "../admin/find.ts";
import { invitesOfRole } from "../admin/role-board.ts";
import type { Role } from "../challenges/roles.ts";
import { decisionsByToken } from "../decisions/service.ts";
import { createStores } from "../storage/stores.ts";
import { adminContext } from "./admin-context.ts";
import { requestOrigin } from "./request-origin.ts";

export interface RolePageData {
  readonly board: Board;
  readonly isMailReady: boolean;
}

export async function rolePageData(role: Pick<Role, "id" | "title">): Promise<RolePageData> {
  const { config, deps, mail } = adminContext();
  const { decisions } = createStores(config.storage);
  const [invites, records, origin, challenges, decisionOf] = await Promise.all([boardInvites(deps.invites), deps.transcripts.list(), requestOrigin(config.appBaseUrl), deps.challenges.list(), decisionsByToken(decisions)]);
  const board = boardOf(invitesOfRole(invites, role, challenges), records, deps.now(), origin, challenges, mail.isReady, decisionOf);
  return { board: withBoardLinks(board, role.id), isMailReady: mail.isReady };
}
