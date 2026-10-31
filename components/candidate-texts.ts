/** Candidate side texts shared by several components; the others stay beside their component. */
export const CANDIDATE_TEXT = {
  /** The back link above the title, to the candidate's dashboard. */
  backToDashboard: "Dashboard",
  /** The permissions check's row states. */
  accessRequired: "Access required",
  ready: "Ready",
  /** The workspace page's status line. */
  workspaceReady: "The workspace is up",
  connected: "Connected",
  workspaceStarting: "Starting your workspace…",
  booting: "Booting…",
  /** Under step 1's running bar while booting, beside the seconds: no phase, no estimate (the boot reports neither). */
  bootLine: "Setting up your workspace…",
  workspaceResetting: "Resetting your workspace…",
  noWorkspace: "No workspace is running.",
  /** A submit or an entry failed: the line no longer says Connected above the error. */
  workspaceUnreachable: "Your workspace could not be reached",
  notConnected: "Not connected",
  /** Time is up and the work is being collected: the chip beside the time-up line. */
  submitting: "Submitting…",
  /** Phones and tablets cannot share a screen: the start page stops here. */
  phoneTitle: "Switch to a computer",
  phoneNeeds: "You need a computer with Chrome, Edge or Firefox for this assessment.",
  phoneWhy:
    "The assessment records your screen, camera and microphone, which a phone or tablet can't share. Open the link from your invitation email on your computer.",
} as const;
