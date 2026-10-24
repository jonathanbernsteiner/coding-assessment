"use client";

import Link from "next/link";
import type { BoardColumn as Column, CandidateCard as Card } from "../../../lib/admin/board.ts";
import type { MenuChoice } from "../../../lib/admin/card-menu.ts";
import { CandidateCard } from "../candidate-card.tsx";
import { BOARD_TEXT } from "../texts.ts";
import { Chip } from "../ui/chip.tsx";

interface BoardColumnProps {
  readonly column: Column;
  /** "View all" in the column head (Completed: the Submissions list). */
  readonly viewAllHref: string | null;
  /** Invited more than 5 days ago and not started (Not Started only): whom to nudge. */
  readonly staleCount: number;
  readonly onChoose: (card: Card, choice: MenuChoice) => void;
}

/** One column of the board: its title and count, then its cards, or "Nobody here right now." */
export function BoardColumn({ column, viewAllHref, staleCount, onChoose }: BoardColumnProps) {
  return (
    <section className="board-column" aria-label={column.title}>
      <header className="board-column-head">
        <h2>
          {column.title} <span className="board-count">{column.cards.length}</span>
        </h2>
        {staleCount === 0 ? null : (
          <Chip tone="progress" title={BOARD_TEXT.staleHint}>{BOARD_TEXT.stale(staleCount)}</Chip>
        )}
        {viewAllHref === null ? null : (
          <Link className="board-column-link" href={viewAllHref}>{BOARD_TEXT.viewAll}</Link>
        )}
      </header>
      {column.cards.length === 0 ? (
        <p className="board-empty">{BOARD_TEXT.emptyColumn}</p>
      ) : (
        <div className="board-cards">
          {column.cards.map((card) => (
            <CandidateCard key={card.token} card={card} onChoose={(choice) => onChoose(card, choice)} />
          ))}
        </div>
      )}
    </section>
  );
}
