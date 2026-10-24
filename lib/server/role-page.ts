/** What the role page reads: the role's board and, when one is picked, a candidate's details. */
import { type Board, boardOf } from "../admin/board.ts";
import { candidateDetailsOf, type CandidateDetails } from "../admin/candidate-details.ts";
import { listedInvites } from "../admin/find.ts";
import { invitesOfRole } from "../admin/role-board.ts";
import { verdictChipsOf } from "../admin/verdict-summary.ts";
import type { Role } from "../challenges/roles.ts";
import { candidateHistory } from "../history/query.ts";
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

export async function rolePageData(role: Pick<Role, "title">, candidate: unknown): Promise<RolePageData> {
  const { config, deps, mail, verdicts, events } = adminContext();
  const [invites, records, allVerdicts, origin, challenges] = await Promise.all([listedInvites(deps.invites), deps.transcripts.list(), verdicts.list(), requestOrigin(config.appBaseUrl), deps.challenges.list()]);
  const board = boardOf(invitesOfRole(invites, role, challenges), records, deps.now(), origin, verdictChipsOf(allVerdicts), challenges);
  const card = pickedCard(board, candidate);
  if (card === null) return { board, details: null, isMailReady: mail.isReady };
  const history = await candidateHistory(events, card.token);
  const own = allVerdicts.filter((verdict) => verdict.token === card.token);
  return { board, details: candidateDetailsOf(card, role.title, history, own), isMailReady: mail.isReady };
}
