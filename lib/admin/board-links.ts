import { rolePath } from "../challenges/roles.ts";
import { boardReviewLinkOf, DEFAULT_QUERY, submissionsHref } from "../submissions/params.ts";
import type { Board, CandidateCard } from "./board.ts";
import type { ListStatus } from "./list-status.ts";

export function withBoardLinks(board: Board, roleId: string): Board {
  const linked = (card: CandidateCard): CandidateCard => (card.reviewHref === null ? card : { ...card, reviewHref: boardReviewLinkOf(card.reviewHref, roleId, rolePath(roleId)) });
  const viewAll = (status: ListStatus) => (status === "not_started" ? null : submissionsHref({ ...DEFAULT_QUERY, tile: status, role: [roleId] }));
  return { ...board, columns: board.columns.map((column) => ({ ...column, cards: column.cards.map(linked), viewAllHref: viewAll(column.status) })) };
}
