import { ASSESSMENT, SUPPORT_EMAIL } from "../assessment.ts";
import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";

const dayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric" });
const timeFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });

/** "Oct 23, 2026 at 2:45 PM PDT": when the assessment was submitted, in Pacific time like the deadline. */
export function formatSubmitted(at: Date): string {
  return `${dayFormatter.format(at)} at ${timeFormatter.format(at)}`;
}

const FEEDBACK_SUBJECT = `Feedback on the ${ASSESSMENT.title} assessment`;

/** Share feedback: an email to the team. */
export const FEEDBACK_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(FEEDBACK_SUBJECT)}`;
