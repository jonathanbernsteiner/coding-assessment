"use client";

import Link from "next/link";
import { hasOwnMeaning } from "./ui/whole-target.ts";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import type { CandidateCard as Card } from "../../lib/admin/board.ts";
import { DecisionChip } from "../decisions/decision-chip.tsx";
import { ChallengesIcon } from "./ui/icons.tsx";
import { CandidateActionsView } from "./candidate-actions/menu.tsx";
import { useCandidateActions } from "./candidate-actions/use-candidate-actions.ts";
import { BOARD_TEXT } from "./texts.ts";
import { StatusChipView } from "./ui/status-chip.tsx";

interface CandidateCardProps {
  readonly card: Card;
}


/**
 * A candidate card: the name, the assessment with its status chip, a Reviewed
 * card's decision, and the ⋯ menu. The whole card is the target: a card past
 * the workspace opens the review (with the board as the list it came from), any other opens Candidate
 * details; Cmd or Ctrl click opens the review in a new tab.
 */
export function CandidateCard({ card }: CandidateCardProps) {
  const router = useRouter();
  const actions = useCandidateActions(card);
  const open = (event: MouseEvent<HTMLElement>) => {
    if (hasOwnMeaning(event.target)) return;
    if (card.reviewHref === null) actions.choose("details");
    else if (event.metaKey || event.ctrlKey) window.open(card.reviewHref, "_blank", "noopener");
    else router.push(card.reviewHref);
  };
  return (
    <article className="candidate-card is-clickable" aria-label={card.name} onClick={open}>
      <div className="candidate-main">
        {card.reviewHref === null ? (
          <button type="button" className="candidate-name" aria-label={BOARD_TEXT.openDetails(card.name)} onClick={() => actions.choose("details")}>
            {card.name}
          </button>
        ) : (
          <Link className="candidate-name" href={card.reviewHref}>{card.name}</Link>
        )}
        <p className="candidate-meta">
          <span className="candidate-challenge">
            <ChallengesIcon />
            {card.assessment}
          </span>
          <StatusChipView view={card.status} />
        </p>
        {card.status.list === "reviewed" ? (
          <p className="candidate-decision">
            <DecisionChip decision={card.decision} />
          </p>
        ) : null}
      </div>
      <CandidateActionsView candidate={card} actions={actions} />
    </article>
  );
}
