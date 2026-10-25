"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { inviteUploadedAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { UserPlusIcon } from "../board/board-icons.tsx";
import { CountPill, DxCard } from "../page-top.tsx";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { CandidateActionsMenu } from "./menu.tsx";
import { showToast } from "./toast-bus.ts";

interface AwaitingInviteProps {
  readonly cards: readonly CandidateCard[];
}

/** The bulk uploaded candidates nobody invited yet: "Uploaded, but no invitation sent.", Invite all, a menu per row. */
export function AwaitingInvite({ cards }: AwaitingInviteProps) {
  const router = useRouter();
  const [isPending, startInvite] = useTransition();
  if (cards.length === 0) return null;

  const inviteAll = () =>
    startInvite(async () => {
      const result = await inviteUploadedAction(cards.map((card) => card.token));
      showToast(result.ok ? { title: TEXT.awaiting.invited(result.invited, result.emailed) } : { title: result.message, tone: "danger" });
      if (result.ok) router.refresh();
    });

  const action = (
    <Button size="sm" icon={<UserPlusIcon />} isBusy={isPending} onClick={inviteAll}>
      {TEXT.awaiting.inviteAll}
    </Button>
  );
  return (
    <DxCard title={TEXT.awaiting.title} badge={<CountPill>{cards.length}</CountPill>} actions={action} padding="none" label={TEXT.awaiting.title} className="awaiting-card">
      <p className="awaiting-text">{TEXT.awaiting.text}</p>
      <div className="awaiting-rows">
        {cards.map((card) => (
          <div key={card.token} className="awaiting-row">
            <span className="awaiting-who">
              <span className="awaiting-name">{card.name}</span>
              <span className="awaiting-email">{card.email}</span>
            </span>
            <Chip>{card.assessment}</Chip>
            <CandidateActionsMenu candidate={card} />
          </div>
        ))}
      </div>
    </DxCard>
  );
}
