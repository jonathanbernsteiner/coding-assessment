import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminShell } from "../../components/admin/shell/admin-shell.tsx";
import { AccountBar } from "../../components/team/account-bar.tsx";
import { ADMIN_NAV, BARE_ADMIN_PATHS } from "../../lib/admin/nav.ts";
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE } from "../../lib/admin/sidebar.ts";
import { COMPANY } from "../../lib/assessment.ts";
import "../../components/admin/ui/ui.css";
import "../../components/admin/shell/shell.css";
import "../../components/team/team.css";
import "./reviewer.css";
import "../../components/admin/shell/legacy.css";

export const metadata: Metadata = {
  title: `${COMPANY} reviews`,
};

/** Every admin page sits in the shell: the sidebar on the left, the page beside it, who is logged in on top. */
export default async function ReviewerLayout({ children }: Readonly<{ children: ReactNode }>) {
  const isCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === SIDEBAR_COLLAPSED;
  return (
    <AdminShell orgName={COMPANY} nav={ADMIN_NAV} barePaths={BARE_ADMIN_PATHS} initialCollapsed={isCollapsed}>
      <AccountBar />
      {children}
    </AdminShell>
  );
}
