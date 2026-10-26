/** The sidebar's items, which one a path belongs to, and its collapsed cookie. Pure, no server imports: the client shell uses it. */
import { SETTINGS_PATH } from "./settings.ts";

export const NAV_IDS = ["dashboard", "roles", "submissions", "challenges"] as const;
export type NavId = (typeof NAV_IDS)[number];

export interface NavItem {
  readonly id: NavId;
  readonly label: string;
  /** Null while the page is not built yet: the item shows, greyed, and links nowhere. */
  readonly href: string | null;
  /** The paths this item owns, each with everything under it. */
  readonly paths: readonly string[];
}

/**
 * Who the sidebar's user row shows: the name, the display name for the avatar (missing: the
 * initials), the role label ("Owner", "Reviewer") and the email for the menu (null for the shared login).
 */
export interface ShellActor {
  readonly name: string;
  readonly displayName?: string | null;
  readonly role: string;
  readonly email?: string | null;
}

/** `pathname` is `path` or a page under it. */
export const isUnder = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Pages no item owns although they sit under /r: Settings is reached from the user menu, not from an item. */
const UNOWNED_PATHS: readonly string[] = [SETTINGS_PATH];

/** The item owning the most specific path that contains `pathname`; null outside every item and on the settings pages. */
export function activeNavId(items: readonly NavItem[], pathname: string): NavId | null {
  if (UNOWNED_PATHS.some((path) => isUnder(pathname, path))) return null;
  const owners = items.flatMap((item) => item.paths.filter((path) => isUnder(pathname, path)).map((path) => ({ id: item.id, length: path.length })));
  const best = owners.reduce<{ readonly id: NavId; readonly length: number } | null>((top, owner) => (top === null || owner.length > top.length ? owner : top), null);
  return best?.id ?? null;
}

/** Pages shown without the sidebar (the login prompt). */
export function isBarePath(barePaths: readonly string[], pathname: string): boolean {
  return barePaths.some((path) => isUnder(pathname, path));
}

/** Remembers a collapsed sidebar per browser; the layout reads it so the first paint is already right. */
export const SIDEBAR_COOKIE = "admin_sidebar";
export const SIDEBAR_COLLAPSED = "collapsed";
const COOKIE_MAX_AGE_SECONDS = 365 * 86_400;

/** The cookie line that stores the choice for every page under /r. */
export function sidebarCookie(isCollapsed: boolean): string {
  return `${SIDEBAR_COOKIE}=${isCollapsed ? SIDEBAR_COLLAPSED : "open"}; Path=/r; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

export const SIDEBAR_NARROW_COOKIE = "admin_sidebar_narrow";
export const SIDEBAR_NARROW_OPEN = "open";

export function sidebarNarrowCookie(isOpen: boolean): string {
  return `${SIDEBAR_NARROW_COOKIE}=${isOpen ? SIDEBAR_NARROW_OPEN : "rail"}; Path=/r; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}
