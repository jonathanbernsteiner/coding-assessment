/** What the role page reads: the role's board and, when one is picked, a candidate's details. */
import { type Board, boardOf } from "../admin/board.ts";
import { candidateDetailsOf, type CandidateDetails } from "../admin/candidate-details.ts";
import { listedInvites } from "../admin/find.ts";
import { invitesOfRole } from "../admin/role-board.ts";
import type { Role } from "../challenges/roles.ts";
import { reviewIdSchema } from "../review/identity.ts";
import { adminContext } from "./admin-context.ts";
import { requestOrigin } from "./request-origin.ts";

export interface RolePageData {
  readonly board: Board;
  readonly details: CandidateDetails | null;
  readonly isMailReady: boolean;
}

/** The card behind ?candidate=<reviewId>, when it is on this role's board. */
function pickedCard(board: Board, candidate: unknown) {
  const reviewId = reviewIdSchema.safeParse(candidate);
  if (!reviewId.success) return null;
  return board.columns.flatMap((column) => column.cards).find((card) => card.reviewId === reviewId.data) ?? null;
}

export async function rolePageData(role: Role, candidate: unknown): Promise<RolePageData> {
  const { config, deps, mail } = adminContext();
  const [invites, records, origin] = await Promise.all([listedInvites(deps.invites), deps.transcripts.list(), requestOrigin(config.appBaseUrl)]);
  const board = boardOf(invitesOfRole(invites, role), records, deps.now(), origin);
  const card = pickedCard(board, candidate);
  const details = card === null ? null : candidateDetailsOf(card, role.title, [], []);
  return { board, details, isMailReady: mail.isReady };
}
