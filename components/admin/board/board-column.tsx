"use client";

import Link from "next/link";
import type { BoardColumn as Column } from "../../../lib/admin/board.ts";
import { CandidateCard } from "../candidate-card.tsx";
import { BellIcon } from "./board-icons.tsx";
import { CountPill } from "../page-top.tsx";
import { BOARD_TEXT } from "../texts.ts";

interface BoardColumnProps {
  readonly column: Column;
  /** "View all" in every column head: Submissions on that tile for this role. */
  readonly viewAllHref: string | null;
  /** "Remind all" in the column head (Not started, while someone has not started and email is set up). */
  readonly onRemindAll: (() => void) | null;
}

export function BoardColumn({ column, viewAllHref, onRemindAll }: BoardColumnProps) {
  return (
    <section className="board-column dx-card" aria-label={column.title}>
      <header className="board-column-head">
        <h2>
          {column.title}
          <CountPill>{column.cards.length}</CountPill>
        </h2>
        {onRemindAll === null ? null : (
          <button type="button" className="board-column-remind" aria-label={BOARD_TEXT.remindAll} title={BOARD_TEXT.remindAll} onClick={onRemindAll}>
            <BellIcon />
          </button>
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
