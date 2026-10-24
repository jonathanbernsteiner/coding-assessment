/** Extend deadline's maths. Pure. */
import type { Challenge } from "../challenges/schema.ts";
import { addDays, deadlineOnDay, formatDeadline, inviteDeadline, pacificDayOf } from "../invite/deadline.ts";
import { type Invite, MAX_EXTENSION_DAYS, MIN_EXTENSION_DAYS } from "../invite/schema.ts";

export const DEFAULT_EXTENSION_DAYS = 3;

/**
 * The deadline with `days` extra days, replacing any earlier extension: counted from the invite's
 * own deadline while the current one is still ahead, from today once it has passed. 11:59 PM PT.
 */
export function extendedDeadline(invite: Invite, challenge: Pick<Challenge, "deadlineDays">, days: number, now: Date): Date {
  const isAhead = Date.parse(invite.deadline) > now.getTime();
  const ownDeadline = inviteDeadline(new Date(invite.createdAt), challenge.deadlineDays);
  const from = isAhead ? pacificDayOf(ownDeadline) : pacificDayOf(now);
  return deadlineOnDay(addDays(from, days));
}

export interface ExtensionOption {
  readonly days: number;
  readonly deadline: string;
  readonly isPast: boolean;
}

/** Every choice of the Extra days field with the deadline it gives, for the dialog's live preview. */
export function extensionOptions(invite: Invite, challenge: Pick<Challenge, "deadlineDays">, now: Date): readonly ExtensionOption[] {
  return Array.from({ length: MAX_EXTENSION_DAYS - MIN_EXTENSION_DAYS + 1 }, (_, index) => {
    const days = MIN_EXTENSION_DAYS + index;
    const deadline = extendedDeadline(invite, challenge, days, now);
    return { days, deadline: formatDeadline(deadline), isPast: deadline.getTime() <= now.getTime() };
  });
}
