/** Where an invite stands for the company board and the candidate dashboard. Pure. */
import { isPastDeadline } from "./deadline.ts";
import { hasStatus, type Invite, type InviteStatus } from "./schema.ts";

/** Every status an invite can be in, for listings that want all of them. */
export const ALL_INVITE_STATUSES = ["uploaded", "invited", "booting", "active", "resetting", "submitting", "submitted"] as const satisfies readonly InviteStatus[];

export const INVITE_STAGES = ["not_started", "in_progress", "completed"] as const;
export type InviteStage = (typeof INVITE_STAGES)[number];

/**
 * not started: invited, the candidate never booted (a crashed boot settles back to this).
 * in progress: booting, working, resetting or submitting. completed: the code is submitted;
 * the walkthrough may still be running or missing.
 */
export function stageOf(invite: Invite): InviteStage {
  if (hasStatus(invite, "invited", "uploaded")) return "not_started";
  if (hasStatus(invite, "submitted")) return "completed";
  return "in_progress";
}

/** Not started and past its deadline: the link only says the invitation has expired (the candidate dashboard's Expired). */
export function isExpired(invite: Invite, now: Date): boolean {
  return stageOf(invite) === "not_started" && isPastDeadline(invite.deadline, now);
}
