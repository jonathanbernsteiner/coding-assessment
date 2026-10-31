"use client";

import { useState, useTransition } from "react";
import { remindAllAction } from "../../../app/r/invites/candidate-actions.ts";
import type { CandidateCard } from "../../../lib/admin/board.ts";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Chip } from "../ui/chip.tsx";
import { Dialog } from "../ui/dialog.tsx";
import { MailIcon } from "./icons.tsx";
import type { ToastMessage } from "./toast.tsx";

interface RemindAllDialogProps {
  /** The Invited candidates who can still be reminded (status invited, resend offered). */
  readonly candidates: readonly CandidateCard[];
  /** remindLeftOutOf: who the Not started count holds that Remind leaves out; null when nobody. */
  readonly leftOut?: string | null;
  readonly onDone: (message: ToastMessage) => void;
  readonly onClose: () => void;
}

/** The Invited candidates who get the invitation again from Remind all. */
export const pendingCandidatesOf = (cards: readonly CandidateCard[]) => cards.filter((card) => card.status.key === "invited" && card.menu.resend);

/**
 * Why Remind names fewer people than the Not started count: that bucket also holds candidates working right now, ones
 * awaiting their first invite and ones never emailed, and Remind only re-sends to the invited who have
 * not opened it. Null when the two counts agree.
 */
export function remindLeftOutOf(cards: readonly CandidateCard[]): string | null {
  const pending = new Set(pendingCandidatesOf(cards).map((card) => card.token));
  const leftOut = cards.filter((card) => card.status.list === "not_started" && card.status.key !== "withdrawn" && !pending.has(card.token));
  const inProgress = leftOut.filter((card) => card.status.chip === "in_progress").length;
  const awaiting = leftOut.filter((card) => card.status.key === "uploaded").length;
  const other = leftOut.length - inProgress - awaiting;
  const parts = [
    ...(inProgress === 0 ? [] : [TEXT.remind.inProgress(inProgress)]),
    ...(awaiting === 0 ? [] : [TEXT.remind.awaiting(awaiting)]),
    ...(other === 0 ? [] : [TEXT.remind.notEmailed(other)]),
  ];
  return parts.length === 0 ? null : TEXT.remind.leftOut(parts);
}

interface Group {
  readonly assessment: string;
  readonly cards: readonly CandidateCard[];
}

/** Grouped by assessment, in card order. */
function groupsOf(cards: readonly CandidateCard[]): readonly Group[] {
  const names = [...new Set(cards.map((card) => card.assessment))];
  return names.map((assessment) => ({ assessment, cards: cards.filter((card) => card.assessment === assessment) }));
}

const toastOf = (sent: number, failed: number): ToastMessage => (failed === 0 ? { title: TEXT.remind.sent(sent) } : { title: TEXT.remind.partly(sent, failed), detail: TEXT.remind.partlyHint, tone: "danger" });

/** "Send reminders": everyone ticked, grouped by assessment, "N selected", Remind N. */
export function RemindAllDialog({ candidates, leftOut = null, onDone, onClose }: RemindAllDialogProps) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set(candidates.map((card) => card.token)));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRemind] = useTransition();
  const groups = groupsOf(candidates);

  const toggle = (tokens: readonly string[], isOn: boolean) => setTicked(new Set(isOn ? [...ticked, ...tokens] : [...ticked].filter((token) => !tokens.includes(token))));

  const remind = () =>
    startRemind(async () => {
      setError(null);
      const result = await remindAllAction([...ticked]);
      if (result.ok) onDone(toastOf(result.sent, result.failed));
      else setError(result.message);
    });

  return (
    <Dialog title={TEXT.remind.title} description={TEXT.remind.text} size="lg" onClose={onClose}>
      {leftOut === null ? null : <p className="muted remind-left-out">{leftOut}</p>}
      {candidates.length === 0 ? (
        <p className="muted">{TEXT.remind.empty}</p>
      ) : (
        <div className="remind-list">
          {groups.map((group) => {
            const tokens = group.cards.map((card) => card.token);
            const isAll = tokens.every((token) => ticked.has(token));
            return (
              <div key={group.assessment}>
                <label className="remind-group">
                  <input type="checkbox" checked={isAll} onChange={(event) => toggle(tokens, event.target.checked)} />
                  <span>{group.assessment}</span>
                  <span className="dx-count">{group.cards.length}</span>
                </label>
                {group.cards.map((card) => (
                  <label key={card.token} className="remind-row">
                    <input type="checkbox" checked={ticked.has(card.token)} onChange={(event) => toggle([card.token], event.target.checked)} />
                    <span className="remind-who">
                      <span className="remind-name">{card.name}</span>
                      <span className="remind-email">{card.email}</span>
                    </span>
                    <Chip>{card.assessment}</Chip>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <div className="remind-footer">
        <span className="remind-count">{TEXT.remind.selected(ticked.size)}</span>
        <Button variant="ghost" onClick={onClose}>{TEXT.cancel}</Button>
        <Button variant="primary" icon={<MailIcon />} disabled={ticked.size === 0} isBusy={isPending} onClick={remind}>{TEXT.remind.button(ticked.size)}</Button>
      </div>
    </Dialog>
  );
}
