import type { ReactNode } from "react";
import type { MenuChoice } from "../../../lib/admin/card-menu.ts";
import { Icon } from "../../icons.tsx";
import { LinkIcon, VideoIcon } from "../board/board-icons.tsx";

/** The card menu's 16 px icons, lucide shapes. */
const ICON_CLASS = "ui-icon";

const UserPenIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M11.5 15H7a4 4 0 0 0-4 4v2" />
    <path d="M21.378 16.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
    <circle cx="10" cy="7" r="4" />
  </Icon>
);

const RotateIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </Icon>
);

const CalendarClockIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" />
    <path d="M16 2v4" />
    <path d="M8 2v4" />
    <path d="M3 10h5" />
    <path d="M17.5 17.5 16 16.3V14" />
    <circle cx="16" cy="16" r="6" />
  </Icon>
);

const TrashIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </Icon>
);

export const MailIcon = () => (
  <Icon className={ICON_CLASS}>
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </Icon>
);

const UserMinusIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 11h-6" />
  </Icon>
);

/** One icon per card menu item. */
export const MENU_ICONS: Readonly<Record<MenuChoice, () => ReactNode>> = {
  details: UserPenIcon,
  reopen: VideoIcon,
  invite: MailIcon,
  resend: RotateIcon,
  copy: LinkIcon,
  extend: CalendarClockIcon,
  remove: TrashIcon,
  withdraw: UserMinusIcon,
  force_delete: TrashIcon,
};
