/** Texts the company side shows. Internal details go to the server log only. */
export const ADMIN_MESSAGES = {
  duplicate: (email: string) => `Candidate with email ${email} has already been invited to this assessment.`,
  notFound: "This candidate no longer exists. Reload the page.",
  mailNotReady: "Email sending is not set up yet",
  sendFailed: "The email could not be sent. Copy the invite link and send it yourself, or try again later.",
  resendNotInvited: "Resend invitation is only for candidates who have not started.",
  extendSubmitted: "They already submitted, so the deadline can no longer be extended.",
  extendPast: (deadline: string) => `That puts the deadline at ${deadline}, which has already passed. Add more days.`,
  removeStarted: "They already started, so they can no longer be removed.",
  reopenNotSubmitted: "Only possible after the assessment is submitted",
  reopenVideoPresent: "They already recorded their walkthrough. Use Record the walkthrough again instead.",
  withdrawNotStarted: "They haven't started yet, so delete the candidate instead.",
  withdrawn: "This candidate is already marked as withdrawn.",
  notUploaded: "This candidate was already invited.",
  nothingToUpload: "Add at least one row with an email address.",
  busy: "The candidate is starting or submitting right now. Try again in a minute.",
  changed: "This candidate changed in the meantime. Reload the page and try again.",
  loggedOut: "Your reviewer session ended. Reload the page and log in again.",
  unexpected: "Something went wrong on our side. Please try again.",
} as const;

/** An error whose message is safe to show on the company page. */
export class AdminError extends Error {
  name = "AdminError";
}
