"use client";

import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useState } from "react";
import { clampColumn, COLUMN_MIN_PX, columnAfterKey, columnMaxPx, defaultColumnPx } from "../../lib/walkthrough/client/record-layout.ts";
import { followPointer } from "./pointer-drag.ts";

export interface ColumnWidth {
  /** Null until the candidate resizes it: the CSS default (about a quarter of the window) holds. */
  readonly width: number | null;
  readonly isDragging: boolean;
  /** For the divider's aria-valuenow and aria-valuemax. */
  readonly valueNow: number;
  readonly valueMax: number;
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Back to the first width (a double click on the divider). */
  readonly reset: () => void;
}

/** The window's width, null while rendering on the server and before the first effect. */
function useViewportWidth(): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const read = () => setWidth(window.innerWidth);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return width;
}

/**
 * The questions column's width, set by dragging the divider or from the keyboard on it (arrows,
 * Home, End); always between the limits for the current window (lib/walkthrough/client/record-layout.ts).
 */
export function useColumnWidth(): ColumnWidth {
  const viewportWidth = useViewportWidth();
  const [chosen, setChosen] = useState<number | null>(null);
  const [isDragging, setDragging] = useState(false);
  const fallback = viewportWidth === null ? COLUMN_MIN_PX : defaultColumnPx(viewportWidth);
  const current = viewportWidth === null ? (chosen ?? fallback) : clampColumn(chosen ?? fallback, viewportWidth);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      setDragging(true);
      // The column is at the right: dragging the divider left widens it.
      followPointer(event, (delta) => setChosen(clampColumn(current - delta.x, window.innerWidth)), () => setDragging(false));
    },
    [current],
  );
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const next = columnAfterKey(event.key, event.shiftKey, current, window.innerWidth);
      if (next === null) return;
      event.preventDefault();
      setChosen(next);
    },
    [current],
  );

  const reset = useCallback(() => setChosen(null), []);

  return {
    width: chosen === null ? null : current,
    isDragging,
    valueNow: current,
    valueMax: viewportWidth === null ? COLUMN_MIN_PX : columnMaxPx(viewportWidth),
    onPointerDown,
    onKeyDown,
    reset,
  };
}
