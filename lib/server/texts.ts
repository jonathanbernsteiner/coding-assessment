/** What the reviewer routes (downloads, clips, exports, previews) answer when they cannot serve, in one place. */
export const ROUTE_TEXT = {
  loggedOut: "Log in as a reviewer first.",
  loggedOutStarter: "Log in to download the starter.",
  unknownCandidate: "Unknown candidate.",
  notFound: "Not found.",
  noRepo: "No submitted repo for this candidate.",
  repoUnreadable: "The submitted repo could not be read.",
  clipNotStored: "This clip is not stored (deleted after the retention period, or never cut).",
  clipUnreadable: "The clip could not be read.",
  noAssessment: "This assessment does not exist.",
  starterUnreadable: "The starter could not be read. Try again in a minute.",
  captureUnreadable: "Live activity could not be read.",
  historyUnreadable: "The history could not be read.",
  exportFailed: "The export could not be made. Try again in a moment.",
  emailUnshown: "The email could not be shown.",
} as const;
