import { Icon } from "../icons.tsx";

/** Line icons only the review page needs, in the shared 16 px Lucide style. */
const ICON_CLASS = "ui-icon";

/** The Timeline tab (lucide "history"). */
export const TimelineIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </Icon>
);

/** The previous candidate (lucide "chevron-up"). */
export const ChevronUpIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="m18 15-6-6-6 6" />
  </Icon>
);

/** Download submission (lucide "download"). */
export const DownloadIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" />
    <path d="M12 15V3" />
  </Icon>
);

/** The Feedback tab (lucide "message-square-text"). */
export const FeedbackIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <path d="M13 8H7" />
    <path d="M17 12H7" />
  </Icon>
);
