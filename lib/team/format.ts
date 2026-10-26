import { formatDate } from "../format/dates.ts";

/** "Sep 6, 2026": the Joined column and the pending invitations' sent date. */
export const formatJoined = (iso: string): string => formatDate(iso);
