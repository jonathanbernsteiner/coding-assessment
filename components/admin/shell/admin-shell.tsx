"use client";

import Link from "next/link";
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { activeNavId, isBarePath, type NavItem, type ShellActor } from "../../../lib/admin/sidebar.ts";
import { SETTINGS_PATH } from "../../../lib/admin/settings.ts";
import { CloseIcon, MenuIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from "../ui/icons.tsx";
import { BrandLogo } from "./brand-mark.tsx";
import { ShellDrawerContext } from "./nav-trigger.tsx";
import { NavigationPending } from "./navigation-pending.tsx";
import { ShellRoomContext, useSidebarRoom } from "./shell-room.ts";
import { SidebarNav } from "./sidebar-nav.tsx";
import { SidebarUser } from "./sidebar-user.tsx";
import { useSidebarState } from "./use-sidebar-state.ts";
import { SHELL_TEXT } from "../texts.ts";

interface AdminShellProps {
  readonly nav: readonly NavItem[];
  /** Paths shown without the sidebar, e.g. the login prompt. */
  readonly barePaths: readonly string[];
  readonly initialCollapsed: boolean;
  /** Expanded by the reader below 1024 px, where the sidebar is the rail otherwise (lib/admin/sidebar.ts). */
  readonly initialNarrowOpen?: boolean;
  /** Who is logged in, for the user row; null on the bare pages. */
  readonly actor?: ShellActor | null;
  /** Ends the login (the user menu's Log out). */
  readonly onLogOut?: () => Promise<void>;
  /** The user row as the login stands now (app/r/shell-actions.ts), asked after every page change. */
  readonly onRefreshActor?: () => Promise<ShellActor | null>;
  readonly children: ReactNode;
}

const noLogOut = async () => {};

/**
 * The user row's person, asked again after every page change: the layout that drew it does not render
 * again on a click, so a role or name changed meanwhile would stay stale until a reload.
 */
function useFreshActor(initial: ShellActor | null, pathname: string, refresh: (() => Promise<ShellActor | null>) | undefined): ShellActor | null {
  const [actor, setActor] = useState(initial);
  const first = useRef(true);
  useEffect(() => setActor(initial), [initial]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (refresh === undefined) return;
    let isCurrent = true;
    refresh()
      .then((fresh) => {
        if (isCurrent && fresh !== null) setActor(fresh);
      })
      // A refresh that fails keeps the row as it was; the next click asks again.
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [pathname, refresh]);
  return actor;
}

interface SidebarProps {
  readonly nav: readonly NavItem[];
  readonly pathname: string;
  readonly isCollapsed: boolean;
  readonly actor: ShellActor | null;
  readonly onLogOut: () => Promise<void>;
  readonly onToggleCollapsed: () => void;
  readonly onCloseDrawer: () => void;
}

/** The brand and the collapse toggle on top, the items, the user row at the bottom (its menu holds Settings). */
function Sidebar({ nav, pathname, isCollapsed, actor, onLogOut, onToggleCollapsed, onCloseDrawer }: SidebarProps) {
  const activeId = activeNavId(nav, pathname);
  const home = nav[0]?.href ?? "/r";
  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-head">
        <Link href={home} className="admin-brand-link" aria-label={SHELL_TEXT.home}>
          <BrandLogo />
        </Link>
        <button type="button" className="admin-icon-button admin-collapse" aria-label={isCollapsed ? SHELL_TEXT.expand : SHELL_TEXT.collapse} aria-pressed={isCollapsed} onClick={onToggleCollapsed}>
          {isCollapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
        </button>
        <button type="button" className="admin-icon-button admin-drawer-close" aria-label={SHELL_TEXT.closeMenu} onClick={onCloseDrawer}>
          <CloseIcon />
        </button>
      </div>
      <SidebarNav label={SHELL_TEXT.main} items={nav} activeId={activeId} />
      <div className="admin-sidebar-foot">
        {actor === null ? null : <SidebarUser actor={actor} settingsHref={SETTINGS_PATH} onLogOut={onLogOut} />}
      </div>
    </aside>
  );
}

/** Every page under /r. */
export function AdminShell({ nav, barePaths, initialCollapsed, initialNarrowOpen = false, actor: initialActor = null, onLogOut = noLogOut, onRefreshActor, children }: AdminShellProps) {
  const { pathname, isCollapsed, toggleCollapsed, isDrawerOpen, setDrawerOpen } = useSidebarState(initialCollapsed);
  const actor = useFreshActor(initialActor, pathname, onRefreshActor);
  const drawer = useMemo(() => ({ isOpen: isDrawerOpen, open: () => setDrawerOpen(true) }), [isDrawerOpen, setDrawerOpen]);
  const { room, isRail, isNarrowOpen, toggle } = useSidebarRoom(isCollapsed, toggleCollapsed, initialNarrowOpen);
  if (isBarePath(barePaths, pathname)) {
    return (
      <main className="admin-bare">
        <div className="admin-bare-noise" aria-hidden="true" />
        <div className="admin-bare-body">
          <BrandLogo className="admin-bare-brand" />
          {children}
        </div>
      </main>
    );
  }
  return (
    <div className="admin-shell" data-collapsed={isRail} data-narrow-open={isNarrowOpen} data-drawer={isDrawerOpen ? "open" : "closed"}>
      <Sidebar nav={nav} pathname={pathname} isCollapsed={isRail} actor={actor} onLogOut={onLogOut} onToggleCollapsed={toggle} onCloseDrawer={() => setDrawerOpen(false)} />
      {/* A page without a topbar of its own keeps this bar on a phone; a page with one opens the drawer from it (nav-trigger.tsx). */}
      <div className="admin-mobile-bar">
        <button type="button" className="admin-icon-button" aria-label={SHELL_TEXT.openMenu} aria-expanded={isDrawerOpen} onClick={() => setDrawerOpen(true)}>
          <MenuIcon />
        </button>
        <BrandLogo />
      </div>
      <div className="admin-backdrop" aria-hidden="true" onClick={() => setDrawerOpen(false)} />
      {/* It reads the query string: a boundary of its own keeps the rest of the shell out of that. */}
      <Suspense fallback={null}>
        <NavigationPending />
      </Suspense>
      <main className="admin-main">
        <ShellDrawerContext value={drawer}>
          <ShellRoomContext value={room}>
            <div className="admin-content reviewer">{children}</div>
          </ShellRoomContext>
        </ShellDrawerContext>
      </main>
    </div>
  );
}
