/** What the one Invite dialog and its buttons say. */
export const INVITE_TEXT = {
  /** Every invite button, wherever it sits. */
  invite: "Invite",
  title: "Invite candidate",
  name: "Name",
  namePlaceholder: "Candidate name",
  email: "Email",
  emailPlaceholder: "candidate@email.com",
  /** The server's own sentences (lib/admin/forms.ts), shown under the field before anything is sent. */
  nameMissing: "Enter the candidate's name.",
  emailInvalid: "Enter a valid email address.",
  assessment: "Assessment",
  /** Under the Assessment field: the role the chosen assessment hires for. */
  forRole: (role: string) => `For the role ${role}.`,
  /** The dialog's own button says just "Invite" too. */
  send: "Invite",
  sending: "Inviting…",
  cancel: "Cancel",
  close: "Close",
  mailNotReady: "Email is not set up: you get a link to send yourself.",
  emailed: (email: string) => `Invitation sent to ${email}.`,
  created: (name: string) => `Invite created for ${name}.`,
  /** No live challenge of an open role at all (the dashboard, Submissions). */
  noChallenge: "No assessment takes invites yet. Set one up under",
  /** A role's board or upload without a live challenge. */
  noRoleChallenge: "This role has no live assessment yet. Copy or upload one under",
  noChallengeLink: "Assessments",
} as const;
