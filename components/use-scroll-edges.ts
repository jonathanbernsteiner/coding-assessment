"use client";

import { type RefObject, useEffect, useState } from "react";

/** Whether a box that scrolls sideways has more content hidden before its start or past its end. */
export interface ScrollEdges {
  readonly hasMoreAtStart: boolean;
  readonly hasMoreAtEnd: boolean;
}

const NO_EDGES: ScrollEdges = { hasMoreAtStart: false, hasMoreAtEnd: false };

/** Sub-pixel scroll positions: within this of the end counts as the end. */
const EDGE_TOLERANCE_PX = 1;

/** Pure: the edges of a scroll box from its scroll metrics. */
export function scrollEdgesOf(box: { readonly scrollLeft: number; readonly scrollWidth: number; readonly clientWidth: number }): ScrollEdges {
  const overflow = box.scrollWidth - box.clientWidth;
  if (overflow <= EDGE_TOLERANCE_PX) return NO_EDGES;
  return { hasMoreAtStart: box.scrollLeft > EDGE_TOLERANCE_PX, hasMoreAtEnd: box.scrollLeft < overflow - EDGE_TOLERANCE_PX };
}

const sameEdges = (a: ScrollEdges, b: ScrollEdges) => a.hasMoreAtStart === b.hasMoreAtStart && a.hasMoreAtEnd === b.hasMoreAtEnd;

/**
 * Follows a box that scrolls sideways (`overflow-x: auto`): which edges hide more content, kept up
 * to date on scroll and whenever the box or its content changes size. The page shows a fade at
 * those edges, so a phone user sees that a table or a long command goes on past the screen.
 */
export function useScrollEdges(box: RefObject<HTMLElement | null>): ScrollEdges {
  const [edges, setEdges] = useState<ScrollEdges>(NO_EDGES);
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const measure = () => setEdges((current) => {
      const next = scrollEdgesOf(element);
      return sameEdges(current, next) ? current : next;
    });
    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => {
      element.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [box]);
  return edges;
}
