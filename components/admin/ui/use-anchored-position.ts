"use client";

import { type RefObject, useLayoutEffect, useState } from "react";
import { type MenuPlacement, type MenuPosition, placeMenu } from "./menu-placement.ts";

/**
 * Keeps an open list next to its trigger in a fixed layer: measured when it opens and again on any
 * scroll or resize, so no scroll box (a table's wrap, a dialog that scrolls) clips it and it never
 * reaches past the screen's edge. Null until measured (the list is rendered hidden for that one frame).
 * The Menu's "…" lists and the Select's option lists both sit in it.
 */
export function useAnchoredPosition(isOpen: boolean, placement: MenuPlacement, trigger: RefObject<HTMLElement | null>, list: RefObject<HTMLElement | null>): MenuPosition | null {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    const place = () => {
      if (trigger.current === null || list.current === null) return;
      setPosition(placeMenu(trigger.current.getBoundingClientRect(), list.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, placement));
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, { capture: true });
    };
  }, [isOpen, placement, trigger, list]);
  return position;
}
