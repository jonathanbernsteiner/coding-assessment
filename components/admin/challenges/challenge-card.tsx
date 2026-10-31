"use client";

import Link from "next/link";
import type { ChallengeCard as Card, ChallengeState } from "../../../lib/challenges/catalog.ts";
import { ClockIcon } from "../../icons.tsx";
import { Chip } from "../ui/chip.tsx";
import type { ChipTone } from "../ui/chip-tones.ts";
import { RolesIcon, SubmissionsIcon } from "../ui/icons.tsx";
import { ChallengeActions } from "./challenge-actions.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.list;

const STATE_TONES: Readonly<Record<ChallengeState, ChipTone>> = { live: "good", draft: "caution", archived: "neutral" };

/**
 * "Live" (green), "Draft" (amber: no question yet, takes no invites) or "Archived" (slate).
 */
export function StateChip({ card }: { readonly card: Pick<Card, "state" | "status"> }) {
  return <Chip tone={STATE_TONES[card.state]}>{card.status}</Chip>;
}

/** Team, role and time limit. */
function MetaChips({ card }: { readonly card: Card }) {
  return (
    <>
      {card.team === "" ? null : <Chip>{card.team}</Chip>}
      <Chip>
        <RolesIcon />
        {card.role}
      </Chip>
      <Chip title={TEXT.timeLimit}>
        <ClockIcon />
        {card.timeLimit}
      </Chip>
    </>
  );
}

interface ChallengeCardProps {
  readonly card: Card;
  /** An Unarchive that failed: the list says so. */
  readonly onError: (message: string) => void;
  /** Every role's title: Copy to role offers the others. */
  readonly roles?: readonly string[];
}

/**
 * A challenge card: title, "Created <date>", the chips, and a
 * footer that names its counts; the "…" menu
 * (ChallengeActions) with Rename, Copy to role…, Download zip and Archive, the same as on its page.
 */
export function ChallengeCard({ card, onError, roles = [] }: ChallengeCardProps) {
  return (
    <article className="challenge-card">
      <div className="challenge-card-head">
        <h2 className="challenge-card-title">
          <Link href={card.href}>{card.title}</Link>
        </h2>
        <ChallengeActions card={card} roles={roles} onError={onError} />
      </div>
      <p className="challenge-card-byline">{CHALLENGE_TEXT.created(card.createdOn)}</p>
      <div className="challenge-chips">
        <StateChip card={card} />
        <MetaChips card={card} />
      </div>
      <p className="challenge-card-foot">
        <span>
          <SubmissionsIcon />
          {card.candidates}
        </span>
        <span>{card.questions}</span>
      </p>
    </article>
  );
}
