import { ROLES_PATH } from "../challenges/roles.ts";
import { LOGIN_PATH, REVIEWER_HOME } from "../server/reviewer-auth.ts";
import { CHALLENGES_PATH } from "../challenges/catalog.ts";
import { SUBMISSIONS_PATH } from "../submissions/params.ts";
import { INVITES_PATH } from "./board.ts";
import { DASHBOARD_PATH } from "./dashboard.ts";
import { SETUP_PATH } from "../team/paths.ts";
import { EMAIL_CHANGE_PATH } from "../team/auth-paths.ts";
import type { NavItem } from "./sidebar.ts";

export const ADMIN_NAV: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", href: DASHBOARD_PATH, paths: [DASHBOARD_PATH]},
  // The list (/r/submissions, and /r that redirects there) and every candidate's review page (/r/<reviewId>).
  { id: "submissions", label: "Submissions", href: SUBMISSIONS_PATH, paths: [REVIEWER_HOME]},
  { id: "challenges", label: "Assessments", href: CHALLENGES_PATH, paths: [CHALLENGES_PATH]},
  { id: "roles", label: "Roles", href: ROLES_PATH, paths: [ROLES_PATH, INVITES_PATH]},
];

/** Shown without the sidebar: the login and the setup-link page (lib/team/paths.ts). */
export const BARE_ADMIN_PATHS: readonly string[] = [LOGIN_PATH, SETUP_PATH, EMAIL_CHANGE_PATH];

