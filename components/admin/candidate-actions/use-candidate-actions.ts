"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { resendAction } from "../../../app/r/invites/actions.ts";
import { inviteUploadedAction } from "../../../app/r/invites/candidate-actions.ts";
import { linkCopiedAction } from "../../../app/r/invites/history-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import type { MenuChoice } from "../../../lib/admin/card-menu.ts";
import { copyText } from "../copy-text.ts";
import { ACTIONS_TEXT, BOARD_TEXT } from "../texts.ts";
import type { ToastMessage } from "./toast.tsx";

/** The dialogs a card menu opens. */
export type DialogKind = "details" | "reopen" | "missing_video" | "withdraw" | "force_delete" | "feedback" | "extend" | "remove";
const DIALOG_CHOICES: readonly MenuChoice[] = ["details", "reopen", "missing_video", "withdraw", "force_delete", "feedback", "extend", "remove"];
const isDialogChoice = (choice: MenuChoice): choice is DialogKind => DIALOG_CHOICES.includes(choice);

/** What the menu does per choice: a page, a direct action with a toast, or one of the dialogs; `done` closes a dialog, toasts and refreshes. */
export function useCandidateActions(card: CandidateCard) {
  const router = useRouter();
  const [open, setOpen] = useState<DialogKind | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [, startAction] = useTransition();
  const clearToast = useCallback(() => setToast(null), []);

  const copyLink = () => {
    void copyText(card.link).then((isCopied) => setToast(isCopied ? { title: ACTIONS_TEXT.copy.done, detail: ACTIONS_TEXT.copy.hint } : { title: BOARD_TEXT.copyFailed(card.link) }));
    void linkCopiedAction(card.token);
  };

  const resend = () =>
    startAction(async () => {
      if (!card.canEmail) {
        setToast({ title: BOARD_TEXT.mailNotReady, tone: "danger" });
        return;
      }
      const result = await resendAction(card.token);
      setToast(result.ok ? { title: ACTIONS_TEXT.resend.sent, detail: ACTIONS_TEXT.resend.resent(card.email) } : { title: result.message, tone: "danger" });
      if (result.ok) router.refresh();
    });

  const invite = () =>
    startAction(async () => {
      const result = await inviteUploadedAction([card.token]);
      setToast(result.ok ? { title: ACTIONS_TEXT.awaiting.invitedOne(card.name) } : { title: result.message, tone: "danger" });
      if (result.ok) router.refresh();
    });

  const choose = (choice: MenuChoice) => {
    setToast(null);
    if (choice === "review") router.push(card.reviewHref ?? `/r/${card.reviewId}`);
    else if (choice === "copy") copyLink();
    else if (choice === "resend") resend();
    else if (choice === "invite") invite();
    else if (isDialogChoice(choice)) setOpen(choice);
  };

  const done = (message: ToastMessage) => {
    setOpen(null);
    setToast(message);
    router.refresh();
  };

  return { open, close: () => setOpen(null), toast, clearToast, choose, done };
}
