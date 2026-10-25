import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";

const dayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric" });
const timeFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, hour: "numeric", minute: "2-digit", timeZoneName: "short" });

/** "Oct 23, 2026 at 2:45 PM PDT": when the assessment was submitted, in Pacific time like the deadline. */
export function formatSubmitted(at: Date): string {
  return `${dayFormatter.format(at)} at ${timeFormatter.format(at)}`;
}

/** Share feedback: an email to the candidate contact (Settings > Organisation) about this assessment ("Feedback on the Library Loans assessment"). */
export function feedbackHref(challengeTitle: string, contact: string): string {
  return `mailto:${contact}?subject=${encodeURIComponent(`Feedback on the ${challengeTitle} assessment`)}`;
}
