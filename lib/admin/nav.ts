/**
 * The admin sidebar: Dashboard, Roles, Submissions, Challenges, Settings. A page that is not built yet
 * has href null and shows greyed; whoever builds it sets its href here.
 */
import { LOGIN_PATH, REVIEWER_HOME } from "../server/reviewer-auth.ts";
import { CHALLENGES_PATH } from "../challenges/catalog.ts";
import { SUBMISSIONS_PATH } from "../submissions/params.ts";
import { INVITES_PATH } from "./board.ts";
import { SETTINGS_PATH } from "./settings.ts";
import type { NavItem } from "./sidebar.ts";

export const ADMIN_NAV: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: null, paths: ["/r/dashboard"] },
  { id: "roles", label: "Roles", href: INVITES_PATH, paths: [INVITES_PATH, "/r/roles"] },
  // The list (/r/submissions, and /r that redirects there) and every candidate's review page (/r/<reviewId>).
  { id: "submissions", label: "Submissions", href: SUBMISSIONS_PATH, paths: [REVIEWER_HOME] },
  { id: "challenges", label: "Challenges", href: CHALLENGES_PATH, paths: [CHALLENGES_PATH] },
  { id: "settings", label: "Settings", href: SETTINGS_PATH, paths: [SETTINGS_PATH] },
];

/** Shown without the sidebar. */
export const BARE_ADMIN_PATHS: readonly string[] = [LOGIN_PATH];

