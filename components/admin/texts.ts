/** After the label of a field a dialog's button waits for (the button stayed grey with no sign why). */
const REQUIRED = "Required";

/** What the company page says, in one place. */
export const BOARD_TEXT = {
  roles: "Roles",
  invite: "Invite",
  cancel: "Cancel",
  mailNotReady: "Email sending is not set up yet",
  copyFailed: (link: string) => `Copy this link by hand: ${link}`,
  menu: (name: string) => `Actions for ${name}`,
  openDetails: (name: string) => `Candidate details of ${name}`,
  extend: "Extend deadline",
  extraDays: "Extra days",
  newDeadline: (deadline: string) => `New deadline: ${deadline}.`,
  reason: "Reason",
  required: REQUIRED,
  reasonPlaceholder: "e.g. illness, travel",
  notify: "Tell the candidate by email",
  notifyHint: "Resends the invitation with the new deadline.",
  extendButton: (days: number, notify: boolean) => `Extend by ${days}d${notify ? " & notify" : ""}`,
  /** The menu's one word for both deletes, the dialog saying what goes. */
  removeTitle: (name: string) => `Delete ${name}?`,
  removeText: "This deletes their invitation, so the link stops working. They haven't started yet, so nothing else is on record. There is no way back.",
  removeButton: "Delete",
  emptyColumn: "No candidates in this column.",
  /** Under a lane that holds more cards than it shows. */
  moreBelow: (count: number) => `${count} more below`,
  search: "Find a candidate",
  filter: "Filter",
  viewAll: "View all",
  bulkUpload: "Bulk upload",
  /** One wording for Remind on the board and an assessment's tab: "Remind 3 not started". */
  remind: (count: number) => `Remind ${count} not started`,
  daysRange: (min: number, max: number) => `Extra days: ${min} to ${max}.`,
} as const;

/** The card menu's dialogs and toasts. */
export const ACTIONS_TEXT = {
  cancel: "Cancel",
  close: "Close",
  required: REQUIRED,
  details: {
    title: "Candidate details",
    text: "Change how this candidate is listed.",
    name: "Name",
    email: "Email",
    status: "Status",
    role: "Role",
    source: "Source",
    invited: "Invited",
    started: "Started",
    submitted: "Submitted",
    emailWarning: "Their link stays the same; emails go to the new address from now on.",
    emailResend: "Send the invitation again so the new address gets it.",
    save: "Save",
    saved: "Candidate details saved",
  },
  reopen: {
    reRecordTitle: "Record the walkthrough again",
    reRecordText: (name: string) => `Let ${name} record a fresh walkthrough using their submitted code.`,
    missingTitle: "Ask for the missing video",
    missingText: (name: string) => `Ask ${name} to complete their required video walkthrough.`,
    days: "Days to record",
    closes: (date: string) => `Window closes ${date}.`,
    reason: "Reason",
    reasonPlaceholder: "e.g. audio was inaudible, candidate requested a retake",
    notify: "Email the candidate",
    reRecordNotifyHint: "Emails them the new recording deadline.",
    missingNotifyHint: "Emails them that only the video is missing, and until when they can record it.",
    button: (notify: boolean) => (notify ? "Reopen and email" : "Reopen"),
    done: (name: string, date: string, isNotified: boolean) => `${name} can record until ${date}${isNotified ? " and they've been notified" : ""}.`,
    doneTitle: "Walkthrough reopened",
  },
  withdraw: {
    title: "Mark as withdrawn",
    text: (name: string) => `Mark ${name} as withdrawn. Their record stays, but it leaves the board and the lists.`,
    reason: "Reason",
    reasonPlaceholder: "e.g. accepted another offer, no longer available",
    button: "Mark as withdrawn",
    done: (name: string) => `${name} marked as withdrawn`,
    doneHint: "Tick Withdrawn in the Filter to see them.",
  },
  forceDelete: {
    title: (name: string) => `Delete ${name}?`,
    text: "This permanently deletes their invite, files, recordings, verdicts, decision and history. Use it for duplicates, tests or when someone asks for their data to be deleted.",
    irreversible: "There is no way back.",
    button: "Delete",
    done: (name: string) => `${name} deleted`,
  },
  remind: {
    title: "Send reminders",
    text: "Everyone ticked gets the invitation once more.",
    empty: "Every invited candidate has started.",
    selected: (count: number) => `${count} selected`,
    button: (count: number) => `Remind ${count}`,
    sent: (count: number) => `Reminder sent to ${count} candidate${count === 1 ? "" : "s"}`,
    partly: (sent: number, failed: number) => `${sent} reminded, ${failed} failed`,
    partlyHint: "You can resend a failed one from its row menu.",
    /** Why Remind's count is below the Not started count: "Not started also counts 1 in progress and 2 awaiting invite, who can't be reminded." */
    leftOut: (parts: readonly string[]) => `Not started also counts ${parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`}, who can't be reminded.`,
    inProgress: (count: number) => `${count} in progress`,
    awaiting: (count: number) => `${count} awaiting invite`,
    notEmailed: (count: number) => `${count} never emailed`,
  },
  resend: {
    sent: "Email sent",
    resent: (email: string) => `Re-sent to ${email}`,
    /** The first email to a candidate who never got one. */
    sentFirst: (email: string) => `Sent to ${email}`,
  },
  copy: {
    done: "Invite link copied",
  },
  upload: {
    title: "Add candidates from a file",
    text: "CSV or TSV.",
    assessment: "Assessment",
    chooseFile: "Choose file",
    orPaste: "or paste below",
    rule: "Start with a header row such as name,email. Only the email column is mandatory.",
    placeholder: "name,email\nJane,jane@x.com",
    button: "Upload",
    uploading: "Uploading…",
    added: (count: number) => `${count} candidate${count === 1 ? "" : "s"} added to Awaiting invite`,
    skipped: (emails: readonly string[]) => `Already on this assessment, skipped: ${emails.join(", ")}`,
    fileUnreadable: "That file could not be read. Paste the rows instead.",
  },
  awaiting: {
    title: "Awaiting invite",
    text: "Uploaded, but no invitation sent.",
    inviteAll: "Invite all",
    invited: (count: number, emailed: number) => (emailed === count ? `Invited ${count} candidate${count === 1 ? "" : "s"}` : `Invited ${count}, emailed ${emailed}`),
    invitedOne: (name: string) => `Invited ${name}`,
  },
} as const;

/** What the dashboard says. */
export const DASHBOARD_TEXT = {
  title: "Dashboard",
  /** The roles pages' crumb. */
  roles: "Roles",
  /** The pill shortcuts under the greeting. */
  shortcuts: "Shortcuts",
  invite: "Invite",
  submissions: "Submissions",
  assessments: "Assessments",
  reviewPending: (count: number) => `${count} review pending`,
  /** What waits for you: the submissions still Review pending (reviewed ones are done, not listed). */
  recent: "Waiting for review",
  noSubmissions: "Nothing waits for a review.",
  viewAll: "View all",
} as const;

/** The roles list's columns. */
export const ROLES_TEXT = {
  role: "Role",
  status: "Status",
  team: "Team",
  type: "Type",
  location: "Location",
  challenges: "Assessments",
  candidates: "Candidates",
} as const;

/** What the admin shell and its user row say. */
export const SHELL_TEXT = {
  collapse: "Collapse sidebar",
  expand: "Expand sidebar",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  main: "Main",
  home: "Dashboard",
  account: (name: string) => `Account menu for ${name}`,
  settings: "Settings",
  logOut: "Log out",
} as const;

/** An unknown address under /r for someone logged in. */
/** A company page that failed to load (app/r/error.tsx): inside the shell, with a retry and the way back. */
export const ERROR_TEXT = {
  title: "This page could not load",
  text: "Something went wrong on our side. Try again, or go back to the dashboard.",
  retry: "Try again",
  back: "Go to the dashboard",
} as const;

export const NOT_FOUND_TEXT = {
  tab: "Not found",
  title: "Page not found",
  text: "There is no such page or candidate here. It may have been removed, or the link is incomplete.",
  back: "Go to the dashboard",
} as const;
