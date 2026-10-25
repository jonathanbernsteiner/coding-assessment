/**
 * The role board's links: a card's review carries the board as the list it came from (Previous / Next, Close
 * back to the board), and every column's "View all" opens Submissions on its tile for this role only. Pure.
 */
import { rolePath } from "../challenges/roles.ts";
import { boardReviewLinkOf, DEFAULT_QUERY, submissionsHref } from "../submissions/params.ts";
import { TILE_STATUSES } from "../submissions/tiles.ts";
import type { Board, CandidateCard } from "./board.ts";
import type { ListStatus } from "./list-status.ts";

export function withBoardLinks(board: Board, roleId: string): Board {
  const linked = (card: CandidateCard): CandidateCard => (card.reviewHref === null ? card : { ...card, reviewHref: boardReviewLinkOf(card.reviewHref, roleId, rolePath(roleId)) });
  const viewAll = (status: ListStatus) => submissionsHref({ ...DEFAULT_QUERY, status: TILE_STATUSES[status], role: [roleId] });
  return { ...board, columns: board.columns.map((column) => ({ ...column, cards: column.cards.map(linked), viewAllHref: viewAll(column.status) })) };
}
