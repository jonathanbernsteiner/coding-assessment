/**
 * The admin sidebar: Dashboard, Roles, Submissions, Challenges, Settings. A page that is not built yet
 * has href null and shows greyed; whoever builds it sets its href here.
 */
import { LOGIN_PATH, REVIEWER_HOME } from "../server/reviewer-auth.ts";
import { INVITES_PATH } from "./board.ts";
import type { NavItem } from "./sidebar.ts";

export const ADMIN_NAV: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: null, paths: ["/r/dashboard"] },
  { id: "roles", label: "Roles", href: INVITES_PATH, paths: [INVITES_PATH, "/r/roles"] },
  // The list and every candidate's review page (/r/<reviewId>).
  { id: "submissions", label: "Submissions", href: REVIEWER_HOME, paths: [REVIEWER_HOME] },
  { id: "challenges", label: "Challenges", href: null, paths: ["/r/challenges"] },
  { id: "settings", label: "Settings", href: null, paths: ["/r/settings"] },
];

/** Shown without the sidebar. */
export const BARE_ADMIN_PATHS: readonly string[] = [LOGIN_PATH];

