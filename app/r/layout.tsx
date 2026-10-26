import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminShell } from "../../components/admin/shell/admin-shell.tsx";
import { ADMIN_NAV, BARE_ADMIN_PATHS } from "../../lib/admin/nav.ts";
import { titleTemplate } from "../../lib/admin/page-title.ts";
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE, SIDEBAR_NARROW_COOKIE, SIDEBAR_NARROW_OPEN } from "../../lib/admin/sidebar.ts";
import { currentActor } from "../../lib/server/reviewer-session.ts";
import { shellActorOf } from "../../lib/server/shell-actor.ts";
import { logOutAction } from "./login/actions.ts";
import { shellActorAction } from "./shell-actions.ts";
import "../../components/admin/ui/ui.css";
import "../../components/admin/shell/shell.css";
import "../../components/team/team.css";
import "./reviewer.css";
import "../../components/admin/shell/legacy.css";

/** Each page names itself: "Submissions · Coding Assessment" (lib/admin/page-title.ts). */
export const metadata: Metadata = { title: titleTemplate() };

/** Every admin page sits in the shell: the sidebar at the left with who is logged in at its bottom, the page beside it. */
export default async function ReviewerLayout({ children }: Readonly<{ children: ReactNode }>) {
  const jar = await cookies();
  const isCollapsed = jar.get(SIDEBAR_COOKIE)?.value === SIDEBAR_COLLAPSED;
  const isNarrowOpen = jar.get(SIDEBAR_NARROW_COOKIE)?.value === SIDEBAR_NARROW_OPEN;
  const actor = await currentActor();
  return (
    <AdminShell nav={ADMIN_NAV} barePaths={BARE_ADMIN_PATHS} initialCollapsed={isCollapsed} initialNarrowOpen={isNarrowOpen} actor={actor === null ? null : shellActorOf(actor)} onLogOut={logOutAction} onRefreshActor={shellActorAction}>
      {children}
    </AdminShell>
  );
}
