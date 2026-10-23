import { isPastDeadline } from "./deadline.ts";
import type { Invite } from "./schema.ts";
import { isStale } from "./transitions.ts";

/** Which candidate screen an invite shows. */
export type InviteView = "start" | "expired" | "booting" | "workspace" | "submitting" | "submitted";

/**
 * The deadline only blocks starting: once the workspace runs, the candidate
 * keeps the full time limit even if the deadline passes meanwhile.
 */
export function viewOf(invite: Invite, now: Date): InviteView {
  const { state } = invite;
  const notStarted = state.status === "invited" || (state.status === "booting" && isStale(state.since, now));
  if (notStarted) return isPastDeadline(invite.deadline, now) ? "expired" : "start";

  switch (state.status) {
    case "booting":
      return "booting";
    case "active":
    case "resetting":
      return "workspace";
    case "submitting":
      return "submitting";
    case "submitted":
      return "submitted";
    default:
      return "start";
  }
}
