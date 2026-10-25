/**
 * Printed in every terminal open in the workspace just before its sandbox stops (workspace/closing-notice.ts),
 * so VS Code, Cursor or an SSH session over the desktop client says why its connection drops.
 */
export const CLOSING_NOTICES = {
  submitted: "Coding Assessment: your assessment has been submitted and this workspace is closing. Close this window and go back to your assessment page for the walkthrough.",
  reset: "Coding Assessment: this workspace is being reset and is closing. Run the connect command from your assessment page again to open the new one.",
} as const;

/** Texts candidates may see. Internal details go to the server log only. */
export const USER_MESSAGES = {
  invalidLink: "This link is not valid. Please use the link from your invitation email.",
  expired: "This invitation has expired.",
  bootFailed: "We couldn't start your workspace. Please try again in a moment.",
  resetFailed: "We couldn't reset your workspace. Please try Reset workspace again.",
  submitFailed: "We couldn't save your work. Please try submitting again.",
  unexpected: "Something went wrong on our side. Please refresh the page and try again.",
  enterFailed: "We couldn't open your workspace. Please use Reset workspace to start a new one.",
  workspaceNotRunning: "Your workspace is not running. Open the assessment page and boot or reset it first.",
  noDesktopAccess: "Desktop editors are not available for this workspace. Please use Browser, or Reset workspace to get a new one.",
  /** The assessment's Setup switched Desktop editors off. */
  browserOnly: "This assessment is taken in the browser editor only. Open your workspace from the assessment page.",
  invalidPublicKey: "The connect command sent a key we can't use. Please run it again.",
  walkthroughNotOpen: "The walkthrough opens once your assessment is submitted.",
  walkthroughOutOfSync: "Your walkthrough got out of step with our server. Reload the page to continue where you left off.",
  walkthroughSubmitted: "Your walkthrough is already submitted.",
  walkthroughWindowClosed: "The window to record your video walkthrough has closed.",
  withdrawnTitle: "This invitation was withdrawn",
  withdrawn: "Coding Assessment withdrew this invitation, so the link no longer opens the assessment.",
  withdrawnContact: "If you think this is a mistake, write to",
  /** Time ran out and the workspace could not be reached: the code is not in, the walkthrough still is. */
  timeUpNotSaved: "Time ran out before your work could be saved from the workspace. Record your walkthrough anyway; the team has been told.",
  notSaved: "Your work could not be saved from the workspace. Record your walkthrough anyway; the team has been told.",
  timeUpSaving: "Time is up. We're submitting your work…",
  timeUpSavingRetry: "Time is up. Your workspace could not be reached just now; we keep trying for a few minutes. You don't need to do anything.",
} as const;

/** An error whose message is safe to show to the candidate. */
export class UserFacingError extends Error {
  name = "UserFacingError";
}

export class InviteNotFoundError extends UserFacingError {
  name = "InviteNotFoundError";
  constructor() {
    super(USER_MESSAGES.invalidLink);
  }
}

export class InviteExpiredError extends UserFacingError {
  name = "InviteExpiredError";
  constructor() {
    super(USER_MESSAGES.expired);
  }
}

/** The walkthrough is not open for this invite (not submitted yet) or is already submitted. */
export class WalkthroughClosedError extends UserFacingError {
  name = "WalkthroughClosedError";
}

/** The record page sent an event or chunk that does not fit where the walkthrough stands. */
export class WalkthroughConflictError extends UserFacingError {
  name = "WalkthroughConflictError";
  readonly reason: string;
  constructor(reason: string) {
    super(USER_MESSAGES.walkthroughOutOfSync);
    this.reason = reason;
  }
}
