/**
 * Whether the video walkthrough may still be recorded. Without a reopened window it is open until
 * it is submitted (the candidate may come back any time). Once the company reopened
 * it ("Record the walkthrough again", "Ask for the missing video"), it stays open until the window's day ends
 * at 11:59 PM PT and counts as expired after that. Pure, no Node imports.
 */
import { addDays, deadlineOnDay, formatDeadline, pacificDayOf } from "../invite/deadline.ts";
import type { InviteIn, ReopenWindow } from "../invite/schema.ts";

/** 11:59 PM PT on the day `days` after today (Pacific): "Window closes Oct 29, 2026 at 11:59 PM PT." */
export function reopenWindowEnd(now: Date, days: number): Date {
  return deadlineOnDay(addDays(pacificDayOf(now), days));
}

type SubmittedState = InviteIn<"submitted">["state"];
type WindowState = Pick<SubmittedState, "walkthrough" | "reopen">;

/** The reopened window has closed and nothing was recorded in it. */
export function isWindowClosed(state: Pick<WindowState, "reopen">, now: Date): boolean {
  return state.reopen !== null && now.getTime() > Date.parse(state.reopen.until);
}

/** The video is still due but its window closed: the dashboard says Expired, the record page refuses. */
export function isVideoExpired(state: WindowState, now: Date): boolean {
  return state.walkthrough?.status !== "submitted" && isWindowClosed(state, now);
}

/** "Oct 29, 2026 at 11:59 PM PT": when the window closes or closed. */
export const formatWindowEnd = (reopen: Pick<ReopenWindow, "until">): string => formatDeadline(new Date(reopen.until));

/** What the candidate reads once the window closed. */
export const WINDOW_TEXT = {
  closedTitle: "Your recording window has closed",
  closed: (reopen: Pick<ReopenWindow, "until">) => `The window to record your video walkthrough closed ${formatWindowEnd(reopen)}. The team will be in touch if they need anything else.`,
  backToDashboard: "Back to dashboard",
} as const;
