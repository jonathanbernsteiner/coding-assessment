/** Share feedback: an email to the candidate contact (Settings > Organisation) about this assessment ("Feedback on the Library Loans assessment"). */
export function feedbackHref(challengeTitle: string, contact: string): string {
  return `mailto:${contact}?subject=${encodeURIComponent(`Feedback on the ${challengeTitle} assessment`)}`;
}
