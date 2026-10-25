import type { ReactNode } from "react";
import type { NavId } from "../../../lib/admin/sidebar.ts";
import type { SettingsSectionId } from "../../../lib/admin/settings.ts";
import { Icon } from "../../icons.tsx";
import { ChallengesIcon, DashboardIcon, RolesIcon, SubmissionsIcon, UserIcon } from "../ui/icons.tsx";

const ICON_CLASS = "ui-icon";

/** lucide building-2: the organisation. */
const BuildingIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
    <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
    <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
    <path d="M10 6h4M10 10h4M10 14h4M10 18h4" />
  </Icon>
);

/** lucide mail: the emails. */
const MailIcon = () => (
  <Icon className={ICON_CLASS}>
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </Icon>
);

/** lucide bell: the notifications. */
const BellIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </Icon>
);

export const NAV_ICONS: Readonly<Record<NavId, () => ReactNode>> = {
  dashboard: DashboardIcon,
  roles: RolesIcon,
  submissions: SubmissionsIcon,
  challenges: ChallengesIcon,
};

export const SETTINGS_ICONS: Readonly<Record<SettingsSectionId, () => ReactNode>> = {
  individual: UserIcon,
  team: SubmissionsIcon,
  organisation: BuildingIcon,
  emails: MailIcon,
  notifications: BellIcon,
};
