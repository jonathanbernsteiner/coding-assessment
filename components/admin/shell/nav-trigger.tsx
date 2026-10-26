"use client";

import { createContext, useContext } from "react";
import { MenuIcon } from "../ui/icons.tsx";

interface ShellDrawer {
  readonly isOpen: boolean;
  readonly open: () => void;
}

/** The admin shell's phone drawer, for the menu button at the start of a page's topbar. */
export const ShellDrawerContext = createContext<ShellDrawer | null>(null);

const OPEN_MENU = "Open menu";

/**
 * Below 768 px the sidebar is a drawer, and the page's own topbar opens it, so a phone has one bar at the
 * top, not the shell's bar over the page's. Hidden on wider screens by the stylesheet; nothing outside the
 * shell.
 */
export function NavTrigger() {
  const drawer = useContext(ShellDrawerContext);
  if (drawer === null) return null;
  return (
    <span className="admin-nav-trigger">
      <button type="button" className="admin-icon-button" aria-label={OPEN_MENU} aria-expanded={drawer.isOpen} onClick={drawer.open}>
        <MenuIcon />
      </button>
      <span className="admin-nav-trigger-divider" aria-hidden="true" />
    </span>
  );
}
