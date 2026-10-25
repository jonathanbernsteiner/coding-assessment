"use client";

import Link from "next/link";
import type { BoardColumn as Column } from "../../../lib/admin/board.ts";
import { CandidateCard } from "../candidate-card.tsx";
import { CountPill } from "../page-top.tsx";
import { BOARD_TEXT } from "../texts.ts";
import { Chip } from "../ui/chip.tsx";

interface BoardColumnProps {
  readonly column: Column;
  /** "View all" in the column head (all but Not started: the Submissions list on that tile). */
  readonly viewAllHref: string | null;
  /** Invited more than 5 days ago and not started (Not started only): whom to nudge. */
  readonly staleCount: number;
  /** "Remind all" in the column head (Not started, while someone has not started and email is set up). */
  readonly onRemindAll: (() => void) | null;
}

export function BoardColumn({ column, viewAllHref, staleCount, onRemindAll }: BoardColumnProps) {
  return (
    <section className="board-column dx-card" aria-label={column.title}>
      <header className="board-column-head">
        <h2>
          {column.title}
          <CountPill>{column.cards.length}</CountPill>
        </h2>
        {staleCount === 0 ? null : (
          <Chip tone="progress" title={BOARD_TEXT.staleHint}>{BOARD_TEXT.stale(staleCount)}</Chip>
        )}
        {onRemindAll === null ? null : (
          <button type="button" className="dx-link board-column-link" onClick={onRemindAll}>{BOARD_TEXT.remindAll}</button>
        )}
        {viewAllHref === null ? null : (
          <Link className="dx-link board-column-link" href={viewAllHref}>{BOARD_TEXT.viewAll}</Link>
        )}
      </header>
      {column.cards.length === 0 ? (
        <p className="board-empty dx-empty">{BOARD_TEXT.emptyColumn}</p>
      ) : (
        <div className="board-cards">
          {column.cards.map((card) => (
            <CandidateCard key={card.token} card={card} />
          ))}
        </div>
      )}
    </section>
  );
}
