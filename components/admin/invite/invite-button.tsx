"use client";

import { useState } from "react";
import type { ChallengeChoice } from "../../../lib/challenges/schema.ts";
import { UserPlusIcon } from "../board/board-icons.tsx";
import { InviteDialog } from "../invite-dialog.tsx";
import { Button } from "../ui/button.tsx";
import { INVITE_TEXT } from "./texts.ts";

export interface InviteButtonProps {
  readonly isMailReady: boolean;
  /** What the dialog offers: `loadInviteSetup()` (lib/server/invite-setup.ts) gives the live challenges of open roles. */
  readonly challenges: readonly ChallengeChoice[];
  /** Picked when the dialog opens: a challenge page passes its own. */
  readonly initialChallengeId?: string;
  /** Null (default) when inviting works; otherwise the button is off and this says why on hover. */
  readonly blockedReason?: string | null;
  /** "primary" (default); "secondary" where the page's one primary is another action. */
  readonly variant?: "primary" | "secondary";
}

/** The primary Invite button with a user-plus icon; it opens the one Invite dialog. */
export function InviteButton({ isMailReady, challenges, initialChallengeId, blockedReason = null, variant = "primary" }: InviteButtonProps) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size="sm" icon={<UserPlusIcon />} disabled={blockedReason !== null} title={blockedReason ?? undefined} onClick={() => setOpen(true)}>
        {INVITE_TEXT.invite}
      </Button>
      {isOpen ? <InviteDialog isMailReady={isMailReady} challenges={challenges} initialChallengeId={initialChallengeId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
