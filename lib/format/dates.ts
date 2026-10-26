/** The zone label is "PT", the one the candidate sees on their deadline ("<Mon D, YYYY> at 11:59 PM PT"), so no page shows PT beside PDT. Pure. */
import { DEADLINE_TIME_ZONE } from "./time-zone.ts";

export const ZONE_LABEL = "PT";

const dateFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric" });
const timeFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, hour: "numeric", minute: "2-digit" });

/** An ISO string or a Date. */
type Instant = string | Date;
const dateOf = (at: Instant): Date => (typeof at === "string" ? new Date(at) : at);

/** "Oct 25, 2026" */
export const formatDate = (at: Instant): string => dateFormatter.format(dateOf(at));

/** "1:45 PM": under a date or a session that already says the day. */
export const formatTime = (at: Instant): string => timeFormatter.format(dateOf(at));

/** "Oct 25, 2026, 1:45 PM PT": a field, a cell, a note's time. */
export const formatDateTime = (at: Instant): string => `${formatDate(at)}, ${formatTime(at)} ${ZONE_LABEL}`;

/** "Oct 25, 2026 at 1:45 PM PT": inside a sentence, the way the deadline reads ("Submitted …", "went out …"). */
export const formatDateAtTime = (at: Instant): string => `${formatDate(at)} at ${formatTime(at)} ${ZONE_LABEL}`;

const zoneFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, timeZoneName: "short" });
/** "PDT" or "PST" for that moment. */
const zoneAt = (at: Instant): string => zoneFormatter.formatToParts(dateOf(at)).find((part) => part.type === "timeZoneName")?.value ?? ZONE_LABEL;

/**
 * "Oct 25, 2026 at 1:45 PM PDT": the candidate's "Submitted …" lines name the zone in force;
 * deadlines keep "PT".
 */
export const formatSubmittedAt = (at: Instant): string => `${formatDate(at)} at ${formatTime(at)} ${zoneAt(at)}`;
