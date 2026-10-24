import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";

const loginFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DEADLINE_TIME_ZONE,
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

/** "Oct 23, 7:36 PM PDT", in Pacific time like every date on the company side; null when never. */
export function formatLastLogin(iso: string | null): string | null {
  return iso === null ? null : loginFormatter.format(new Date(iso));
}

const joinedFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric" });

/** "Sep 6, 2026", in Pacific time: the Joined column and the pending invitations' sent date. */
export function formatJoined(iso: string): string {
  return joinedFormatter.format(new Date(iso));
}
