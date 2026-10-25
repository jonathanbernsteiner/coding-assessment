import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminShell } from "../../components/admin/shell/admin-shell.tsx";
import { TEAM_TEXT } from "../../components/team/texts.ts";
import { ADMIN_NAV, BARE_ADMIN_PATHS } from "../../lib/admin/nav.ts";
import { titleTemplate } from "../../lib/admin/page-title.ts";
import { type ShellActor, SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from "../../lib/admin/sidebar.ts";
import { currentActor } from "../../lib/server/reviewer-session.ts";
import { type Actor, ROLE_LABELS, roleOf } from "../../lib/team/schema.ts";
import { logOutAction } from "./login/actions.ts";
import "../../components/admin/ui/ui.css";
import "../../components/admin/shell/shell.css";
import "../../components/team/team.css";
import "./reviewer.css";
import "../../components/admin/shell/legacy.css";

export const metadata: Metadata = { title: titleTemplate() };

/** The user row's name, avatar, role and email; the shared password shows as its own name and no email. */
const shellActorOf = (actor: Actor): ShellActor => ({
  name: actor.kind === "member" ? actor.member.name : TEAM_TEXT.breakGlassName,
  displayName: actor.kind === "member" ? (actor.member.displayName ?? null) : null,
  role: ROLE_LABELS[roleOf(actor)],
  email: actor.kind === "member" ? actor.member.email : null,
});

/** Every admin page sits in the shell: the sidebar at the left with who is logged in at its bottom, the page beside it. */
export default async function ReviewerLayout({ children }: Readonly<{ children: ReactNode }>) {
  const isCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === SIDEBAR_COLLAPSED;
  const actor = await currentActor();
  return (
    <AdminShell nav={ADMIN_NAV} barePaths={BARE_ADMIN_PATHS} initialCollapsed={isCollapsed} actor={actor === null ? null : shellActorOf(actor)} onLogOut={logOutAction}>
      {children}
    </AdminShell>
  );
}
