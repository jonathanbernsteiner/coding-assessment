/**
 * The card menu's items, only those that apply to the candidate:
 * Candidate details, Copy invite link, Resend invitation, Extend deadline, Reopen walkthrough,
 * Withdraw, Delete. Nothing greyed: an item that does not apply is not there. View report is gone
 * (the row and the card open the review), Generate feedback too. Pure.
 */
import type { CandidateCard } from "./board.ts";

/** "remove" and "force_delete" are both "Delete": the first for a candidate who never started, the second once they did. */
export const MENU_CHOICES = ["details", "copy", "invite", "resend", "extend", "reopen", "withdraw", "remove", "force_delete"] as const;
export type MenuChoice = (typeof MENU_CHOICES)[number];

export interface CardMenuItem {
  readonly id: MenuChoice;
  readonly label: string;
  /** Destructive: red, after a separator. */
  readonly tone?: "danger";
  /** A grey second line: which email Reopen walkthrough sends. */
  readonly hint?: string;
}

const MENU_LABELS = {
  details: "Candidate details",
  copy: "Copy invite link",
  /** An uploaded candidate's first email, or an invite that never went out. */
  invite: "Send invitation",
  resend: "Resend invitation",
  /** One item: the missing-video email when the video is missing, else the re-record one. */
  reopen: "Reopen walkthrough",
  withdraw: "Withdraw",
  delete: "Delete",
} as const;

/** Reopen walkthrough's second line, naming the email the dialog sends when its tick is on. */
const REOPEN_HINTS = { missingVideo: "Sends the missing-video email", reRecord: "Sends the re-record email" } as const;

type MenuCard = Pick<CandidateCard, "menu" | "extend" | "resendLabel" | "isVideoMissing" | "canEmail">;

/** Only while email is set up: without it the dialog sends nothing. */
function reopenHint(card: MenuCard): string | undefined {
  if (!card.canEmail) return undefined;
  return card.isVideoMissing ? REOPEN_HINTS.missingVideo : REOPEN_HINTS.reRecord;
}

/** "Send invitation" while no email ever went out, else "Resend invitation". */
export const resendLabelOf = (emailedAt: string | null): string => (emailedAt === null ? MENU_LABELS.invite : MENU_LABELS.resend);

export function menuItemsOf(card: MenuCard): readonly CardMenuItem[] {
  const offered: readonly (CardMenuItem | null)[] = [
    { id: "details", label: MENU_LABELS.details },
    card.menu.copy ? { id: "copy", label: MENU_LABELS.copy } : null,
    card.menu.invite ? { id: "invite", label: MENU_LABELS.invite } : null,
    card.menu.resend ? { id: "resend", label: card.resendLabel } : null,
    card.extend === null ? null : { id: "extend", label: card.extend.label },
    card.menu.reopen ? { id: "reopen", label: MENU_LABELS.reopen, hint: reopenHint(card) } : null,
    // "danger" also draws the separator before the first of them; candidate-actions.css keeps Withdraw in the text colour.
    card.menu.withdraw ? { id: "withdraw", label: MENU_LABELS.withdraw, tone: "danger" } : null,
    card.menu.remove ? { id: "remove", label: MENU_LABELS.delete, tone: "danger" } : null,
    card.menu.forceDelete ? { id: "force_delete", label: MENU_LABELS.delete, tone: "danger" } : null,
  ];
  return offered.filter((item): item is CardMenuItem => item !== null);
}

export const isMenuChoice = (value: string): value is MenuChoice => (MENU_CHOICES as readonly string[]).includes(value);
