/** What the role forms and services say when they refuse something; the pages' own labels live in components/admin/roles/texts.ts. */
export const ROLE_FORM_MESSAGES = {
  title: "Enter the role's title.",
  titleLength: "Keep the title under 80 characters.",
  team: "Pick a team, or type a new one.",
  location: "Pick at least one location, or type a new one.",
  locationLength: "Keep each location under 80 characters.",
  locationTwice: "Each location once, please.",
  tooManyLocations: (max: number) => `A role has ${max} locations at most.`,
  employmentType: "Choose an employment type from the list.",
  savedMeanwhile: "Someone saved this role in the meantime. Reload the page.",
} as const;

export const ROLE_MESSAGES = {
  /** What a closed role says. */
  closed: "New invitations are off until the role is reopened.",
  unknown: "This role does not exist any more. Reload the page.",
  titleTaken: "A role with this title exists already.",
  alreadyFilled: "This role is already marked as filled.",
  alreadyOpen: "This role is already open.",
  hasAssessments: "A role with assessments can't be deleted.",
  lastRole: "Keep at least one role: it is the last one.",
} as const;
