/**
 * The admin sidebar: Dashboard, Submissions, Assessments (challenges in the code), Roles. Settings is not an item: the user row's menu holds it. A page that is not built yet has href null and shows greyed; whoever builds it sets its href here.
 */
import { ROLES_PATH } from "../challenges/roles.ts";
import { LOGIN_PATH, REVIEWER_HOME } from "../server/reviewer-auth.ts";
import { CHALLENGES_PATH } from "../challenges/catalog.ts";
import { SUBMISSIONS_PATH } from "../submissions/params.ts";
import { DASHBOARD_PATH } from "./dashboard.ts";
import { SETUP_PATH } from "../team/paths.ts";
import { EMAIL_CHANGE_PATH } from "../team/auth-paths.ts";
import type { NavItem } from "./sidebar.ts";

export const ADMIN_NAV: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: DASHBOARD_PATH, paths: [DASHBOARD_PATH]},
  // The list (/r/submissions) and every candidate's review page (/r/<reviewId>).
  { id: "submissions", label: "Submissions", href: SUBMISSIONS_PATH, paths: [REVIEWER_HOME]},
  { id: "challenges", label: "Assessments", href: CHALLENGES_PATH, paths: [CHALLENGES_PATH]},
  // The roles list and each role's candidates board.
  { id: "roles", label: "Roles", href: ROLES_PATH, paths: [ROLES_PATH]},
];

/** Shown without the sidebar: the login and the setup-link page (lib/team/paths.ts). */
export const BARE_ADMIN_PATHS: readonly string[] = [LOGIN_PATH, SETUP_PATH, EMAIL_CHANGE_PATH];

