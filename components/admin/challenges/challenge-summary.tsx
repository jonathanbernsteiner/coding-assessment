import type { ReactNode } from "react";
import type { ChallengeCard } from "../../../lib/challenges/catalog.ts";
import type { SnapshotChip } from "../../../lib/challenges/snapshot-view.ts";
import { EntityChip } from "../ui/entity-chip.tsx";
import { ChallengesIcon, RolesIcon } from "../ui/icons.tsx";
import { StateChip } from "./challenge-card.tsx";
import { SnapshotStatus } from "./snapshot-status.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.summary;

export interface ChallengeSummaryView {
  readonly card: ChallengeCard;
  /** Why it takes no invites (no question, archived, its role filled); null when it does. */
  readonly blockedReason: string | null;
  /** "7 days" or "Oct 30, 2026", with the line under it. */
  readonly deadline: { readonly value: string; readonly sub: string };
  /** "25:20 of recording" */
  readonly recording: string;
  readonly questionCount: number;
  readonly snapshot: SnapshotChip;
}

function Stat({ label, sub, children }: { readonly label: string; readonly sub?: string | null; readonly children: ReactNode }) {
  return (
    <div className="dx-stat">
      <dt>{label}</dt>
      <dd>
        {children}
        {sub === undefined || sub === null ? null : <span className="dx-stat-sub">{sub}</span>}
      </dd>
    </div>
  );
}

const Number = ({ children }: { readonly children: ReactNode }) => <span className="dx-stat-value dx-stat-value--number">{children}</span>;

/**
 * A header strip "CHALLENGE" and a 4 × 2 grid with a label on every value, so no count stands alone: Status,
 * Role, Time limit, Deadline; Candidates, Questions, Workspace, Created.
 */
export function ChallengeSummary({ view, challengeId }: { readonly view: ChallengeSummaryView; readonly challengeId: string }) {
  const { card, blockedReason, deadline, recording, questionCount, snapshot } = view;
  return (
    <section className="dx-card challenge-summary" aria-label={TEXT.title}>
      <div className="dx-summary-head">
        <span className="dx-summary-mark">
          <ChallengesIcon />
        </span>
        <h2>{TEXT.title}</h2>
      </div>
      <dl className="dx-stats">
        <Stat label={TEXT.status} sub={blockedReason}>
          <span className="dx-stat-value challenge-chips">
            <StateChip card={card} />
          </span>
        </Stat>
        <Stat label={TEXT.role} sub={card.team === "" ? null : card.team}>
          <span className="dx-stat-value">
            <EntityChip icon={<RolesIcon />} href={card.roleHref} title={card.role}>{card.role}</EntityChip>
          </span>
        </Stat>
        <Stat label={TEXT.timeLimit}>
          <Number>{card.timeLimit}</Number>
        </Stat>
        <Stat label={TEXT.deadline} sub={deadline.sub}>
          <Number>{deadline.value}</Number>
        </Stat>
        <Stat label={TEXT.candidates}>
          <Number>{card.inviteCount}</Number>
        </Stat>
        <Stat label={TEXT.questions} sub={questionCount === 0 ? TEXT.noQuestions : recording}>
          <Number>{questionCount}</Number>
        </Stat>
        <Stat label={TEXT.workspace}>
          <span className="dx-stat-value">
            <SnapshotStatus challengeId={challengeId} chip={snapshot} />
          </span>
        </Stat>
        <Stat label={TEXT.created}>
          <Number>{card.createdOn}</Number>
        </Stat>
      </dl>
    </section>
  );
}
