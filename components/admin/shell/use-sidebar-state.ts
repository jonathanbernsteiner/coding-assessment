"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sidebarCookie } from "../../../lib/admin/sidebar.ts";

/** Collapsed (stored in a cookie for the next page load) and, on a phone, whether the drawer is open. */
export function useSidebarState(initialCollapsed: boolean) {
  const [isCollapsed, setCollapsed] = useState(initialCollapsed);
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  // Null outside the App Router (a test render): no section is active then.
  const pathname = usePathname() ?? "";

  // A tap on a link in the drawer opens a new page: the drawer closes with it.
  useEffect(() => setDrawerOpen(false), [pathname]);

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    setCollapsed(next);
    document.cookie = sidebarCookie(next);
  };
  return { pathname, isCollapsed, toggleCollapsed, isDrawerOpen, setDrawerOpen } as const;
}
