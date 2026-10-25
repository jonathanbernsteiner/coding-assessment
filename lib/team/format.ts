import { formatDate, formatDateTime } from "../format/dates.ts";

/** "Oct 23, 2026, 7:36 PM PT", like every date on the company side; null when never. */
export function formatLastLogin(iso: string | null): string | null {
  return iso === null ? null : formatDateTime(iso);
}

/** "Sep 6, 2026": the Joined column and the pending invitations' sent date. */
export const formatJoined = (iso: string): string => formatDate(iso);
