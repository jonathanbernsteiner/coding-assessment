"use client";

import Link from "next/link";
import { type RefObject, useEffect, useRef, useState } from "react";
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
  /** How many Remind would email: "Remind 3 not started", the same words as on an assessment's tab. */
  readonly remindCount?: number;
  /** Why Remind names fewer than the column counts, on hover; null when they agree. */
  readonly remindHint?: string | null;
}

/**
 * One column of the board as a lane on the subtle fill: a head, then its cards,
 * or "No candidates in this column." Where four narrow columns cannot fit Remind and View all beside the title, the two
 * move under it in every head of the row alike, so the four columns still start their cards level.
 */
/**
 * How many cards of the lane end below what it shows, so a fade and "N more below" can say so.
 * Measured again on a scroll and whenever the lane or a card changes size (fonts and chips settle after the first paint).
 */
function useMoreBelow(box: RefObject<HTMLDivElement | null>, count: number): number {
  const [hidden, setHidden] = useState(0);
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const measure = () => {
      const bottom = element.getBoundingClientRect().bottom;
      setHidden([...element.children].filter((card) => card.getBoundingClientRect().bottom > bottom + 1).length);
    };
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    for (const target of [element, ...element.children]) observer.observe(target);
    return () => {
      element.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [box, count]);
  return hidden;
}

export function BoardColumn({ column, viewAllHref, onRemindAll, remindCount = 0, remindHint = null }: BoardColumnProps) {
  const cards = useRef<HTMLDivElement>(null);
  const hidden = useMoreBelow(cards, column.cards.length);
  return (
    <section className="board-column dx-card" aria-label={column.title}>
      <header className="board-column-head">
        <h2>
          {column.title}
          <CountPill>{column.cards.length}</CountPill>
        </h2>
        <span className="board-column-actions">
          {onRemindAll === null ? null : (
            <button type="button" className="board-column-remind dx-link" title={remindHint ?? undefined} onClick={onRemindAll}>
              <BellIcon />
              {BOARD_TEXT.remind(remindCount)}
            </button>
          )}
          {viewAllHref === null ? null : (
            <Link className="dx-link board-column-link" href={viewAllHref}>{BOARD_TEXT.viewAll}</Link>
          )}
        </span>
      </header>
      {column.cards.length === 0 ? (
        <p className="board-empty dx-empty">{BOARD_TEXT.emptyColumn}</p>
      ) : (
        <div className="board-lane">
          <div className="board-cards" ref={cards}>
            {column.cards.map((card) => (
              <CandidateCard key={card.token} card={card} />
            ))}
          </div>
          {hidden === 0 ? null : <p className="board-more" aria-hidden="true">{BOARD_TEXT.moreBelow(hidden)}</p>}
        </div>
      )}
    </section>
  );
}
