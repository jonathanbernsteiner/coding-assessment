import { Icon } from "../icons.tsx";

const ICON_CLASS = "ui-icon";

/** Challenge: a file with code marks. */
export const ChallengeIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="m10 13-2 2 2 2" />
    <path d="m14 13 2 2-2 2" />
  </Icon>
);

/** Role: a briefcase. */
export const RoleIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    <rect width="20" height="14" x="2" y="6" rx="2" />
  </Icon>
);

/** Status: a dot in a circle. */
export const StatusIcon = () => (
  <Icon className={ICON_CLASS}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="1" />
  </Icon>
);

/** Decision: a check in a circle. */
export const DecisionIcon = () => (
  <Icon className={ICON_CLASS}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </Icon>
);

/** Needs a nudge: a bell. */
export const NudgeIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </Icon>
);

/** Date range: a calendar. */
export const CalendarIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M8 2v4" />
    <path d="M16 2v4" />
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M3 10h18" />
  </Icon>
);

/** Reviewer: a person. */
export const ReviewerIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </Icon>
);

/** Remove a filter: a cross. */
export const XIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icon>
);
