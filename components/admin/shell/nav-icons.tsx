import type { ReactNode } from "react";
import type { NavId } from "../../../lib/admin/sidebar.ts";
import { ChallengesIcon, DashboardIcon, RolesIcon, SettingsIcon, SubmissionsIcon } from "../ui/icons.tsx";

export const NAV_ICONS: Readonly<Record<NavId, () => ReactNode>> = {
  dashboard: DashboardIcon,
  roles: RolesIcon,
  submissions: SubmissionsIcon,
  challenges: ChallengesIcon,
  settings: SettingsIcon,
};
