"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { BellIcon } from "../board/board-icons.tsx";
import { pendingCandidatesOf, RemindAllDialog, remindLeftOutOf } from "../candidate-actions/remind-all-dialog.tsx";
import { showToast } from "../candidate-actions/toast-bus.ts";
import type { ToastMessage } from "../candidate-actions/toast.tsx";
import { Button } from "../ui/button.tsx";
import { BOARD_TEXT } from "../texts.ts";

/** Whether Remind is offered: someone invited has not started, and email is set up (as on the board). Pure. */
export const offersRemind = (pendingCount: number, isMailReady: boolean): boolean => isMailReady && pendingCount > 0;

interface RemindButtonProps {
  readonly cards: readonly CandidateCard[];
  readonly isMailReady: boolean;
}

/**
 * "Remind N not started" on the assessment's Submissions tab, a labelled ghost button beside Export CSV at the
 * toolbar's right. It opens
 * Remind all for this assessment's candidates who are invited and not started, and is not there otherwise.
 */
export function RemindButton({ cards, isMailReady }: RemindButtonProps) {
  const router = useRouter();
  const [isReminding, setReminding] = useState(false);
  const pending = pendingCandidatesOf(cards);
  const leftOut = remindLeftOutOf(cards);
  if (!offersRemind(pending.length, isMailReady)) return null;
  const done = (message: ToastMessage) => {
    setReminding(false);
    showToast(message);
    router.refresh();
  };
  return (
    <>
      <Button variant="ghost" size="sm" icon={<BellIcon />} title={leftOut ?? undefined} onClick={() => setReminding(true)}>
        {BOARD_TEXT.remind(pending.length)}
      </Button>
      {isReminding ? <RemindAllDialog candidates={pending} leftOut={leftOut} onDone={done} onClose={() => setReminding(false)} /> : null}
    </>
  );
}
