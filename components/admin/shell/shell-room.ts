"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { sidebarNarrowCookie } from "../../../lib/admin/sidebar.ts";

/** The full sidebar's width (app/tokens.css --sidebar-width). */
const SIDEBAR_FULL_PX = 224;
/** The least a page's own column keeps beside the sidebar and a side panel. */
const MIN_CONTENT_PX = 640;
/** Below this the sidebar is the phone's drawer and takes no room beside the page (shell.css). */
const DRAWER_BELOW_PX = 768;
const RAIL_BELOW_PX = 1024;
/** A panel never takes more than this share of the window (components/review/use-review-panel.ts). */
const PANEL_MAX_SHARE = 0.5;

/** A page's side panel as the shell sees it: how wide it is, and how to close it when the sidebar wants its room back. */
export interface SidePanel {
  readonly width: number;
  readonly onYield: () => void;
}

interface ShellRoom {
  readonly setPanel: (panel: SidePanel | null) => void;
}

export const ShellRoomContext = createContext<ShellRoom | null>(null);

function subscribeResize(onChange: () => void): () => void {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

/** The window's width; 0 on the server, where nothing is squeezed. */
function useViewportWidth(): number {
  return useSyncExternalStore(subscribeResize, () => window.innerWidth, () => 0);
}

/** True when the full sidebar and the panel would leave the page's column under 640 px. */
export function isSqueezed(viewport: number, panel: SidePanel | null): boolean {
  if (panel === null || panel.width <= 0 || viewport < DRAWER_BELOW_PX) return false;
  const panelWidth = Math.min(panel.width, viewport * PANEL_MAX_SHARE);
  return viewport - SIDEBAR_FULL_PX - panelWidth < MIN_CONTENT_PX;
}

/**
 * A page's side panel reports its width to the shell while it shows beside the page (0 when closed or a
 * drawer); `onYield` closes it when the reader expands the sidebar again on a narrow window.
 */
export function useShellRoom(width: number, onYield: () => void): void {
  const room = useContext(ShellRoomContext);
  const yieldRef = useRef(onYield);
  useEffect(() => {
    yieldRef.current = onYield;
  });
  useEffect(() => {
    if (room === null) return;
    room.setPanel(width > 0 ? { width, onYield: () => yieldRef.current() } : null);
    return () => room.setPanel(null);
  }, [room, width]);
}

/** True from 768 to 1023 px: the sidebar is the rail there unless the reader expanded it. */
export const isNarrow = (viewport: number) => viewport >= DRAWER_BELOW_PX && viewport < RAIL_BELOW_PX;

/**
 * The sidebar as the shell shows it: below 1024 px the rail unless the reader expanded it there (its own
 * cookie), above that the reader's choice (the rail cookie); either way the rail while a side panel needs
 * the room. Expanding it then gives the room back to the sidebar.
 */
export function useSidebarRoom(isCollapsed: boolean, toggleCollapsed: () => void, initialNarrowOpen: boolean) {
  const [panel, setPanel] = useState<SidePanel | null>(null);
  const [isNarrowOpen, setNarrowOpen] = useState(initialNarrowOpen);
  const viewport = useViewportWidth();
  const squeezed = isSqueezed(viewport, panel);
  const isNarrowViewport = isNarrow(viewport);
  const isRail = (isNarrowViewport ? !isNarrowOpen : isCollapsed) || squeezed;
  const room = useMemo(() => ({ setPanel }), []);
  const toggle = () => {
    const isExpanding = isRail;
    if (isExpanding && squeezed) panel?.onYield();
    if (isNarrowViewport) {
      setNarrowOpen(isExpanding);
      document.cookie = sidebarNarrowCookie(isExpanding);
      return;
    }
    if (isCollapsed === isExpanding) toggleCollapsed();
  };
  return { room, isRail, isNarrowOpen, toggle } as const;
}
