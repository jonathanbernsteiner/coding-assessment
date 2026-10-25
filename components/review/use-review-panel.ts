"use client";

import { type KeyboardEvent, type PointerEvent, type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from "react";

export const PANEL_MIN_WIDTH = 300;
export const PANEL_MAX_WIDTH = 900;
/** The CSS variable the frame's grid reads; set straight on the frame while dragging, so nothing re-renders per move. */
export const PANEL_WIDTH_VAR = "--review-panel-width";
const OPEN_KEY = "review_panel_open";
const WIDTH_KEY = "review_panel_width";
const DRAG_THRESHOLD_PX = 3;
/** One arrow key press on the edge. */
const KEY_STEP_PX = 16;
const VIEWPORT_FRACTION = 0.5;
const COLLAPSE_BELOW_PX = 1280;
const PHONE_QUERY = "(max-width: 900px)";

function subscribePhone(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on a phone-width window; false while rendering on the server. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}

const maxWidth = () => Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, Math.round(window.innerWidth * VIEWPORT_FRACTION)));
export const clampWidth = (px: number, max: number = PANEL_MAX_WIDTH) => Math.round(Math.min(Math.max(px, PANEL_MIN_WIDTH), max));

type Store = "local" | "session";
const storeOf = (store: Store) => (store === "local" ? window.localStorage : window.sessionStorage);

function read(store: Store, key: string): string | null {
  try {
    return storeOf(store).getItem(key);
  } catch {
    return null;
  }
}

function write(store: Store, key: string, value: string): void {
  try {
    storeOf(store).setItem(key, value);
  } catch {
    // A blocked storage only forgets the choice.
  }
}

export interface ReviewPanel {
  /** Whether the panel shows: beside the page, or on a phone as the drawer. */
  readonly isShown: boolean;
  readonly isPhone: boolean;
  readonly width: number;
  readonly toggle: () => void;
  /** Closes the phone drawer (its ×, the backdrop, Escape). */
  readonly closeDrawer: () => void;
  readonly edge: {
    readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  };
}

/**
 * Open or closed (for the session; open by default on a window of 1280 px or more) and how wide (kept).
 * Dragging the panel's left edge resizes it; a click on the edge closes it; the arrow keys resize it
 * from the keyboard. On a phone the panel is a drawer, closed until the topbar's toggle opens it.
 */
export function useReviewPanel(frame: RefObject<HTMLElement | null>): ReviewPanel {
  const [isOpen, setOpen] = useState(true);
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const [width, setWidth] = useState(PANEL_MIN_WIDTH);
  const isPhone = useIsPhone();
  useEffect(() => {
    const chosen = read("session", OPEN_KEY);
    setOpen(chosen === null ? window.innerWidth >= COLLAPSE_BELOW_PX : chosen !== "closed");
    const stored = Number(read("local", WIDTH_KEY));
    if (Number.isFinite(stored) && stored > 0) setWidth(clampWidth(stored));
  }, []);

  const toggle = useCallback(() => {
    if (window.matchMedia(PHONE_QUERY).matches) {
      setDrawerOpen((was) => !was);
      return;
    }
    setOpen((was) => {
      write("session", OPEN_KEY, was ? "closed" : "open");
      return !was;
    });
  }, []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  // The drag already wrote the value on the frame; the frame's own style prop takes over from the same value.
  const commit = useCallback((px: number) => {
    const next = clampWidth(px);
    setWidth(next);
    write("local", WIDTH_KEY, String(next));
  }, []);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const startX = event.clientX;
      const max = maxWidth();
      const base = Math.min(width, max);
      let next = base;
      let hasMoved = false;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
      const onMove = (move: globalThis.PointerEvent) => {
        const delta = move.clientX - startX;
        if (!hasMoved && Math.abs(delta) <= DRAG_THRESHOLD_PX) return;
        hasMoved = true;
        // The panel is on the right: dragging its edge to the left makes it wider.
        next = clampWidth(base - delta, max);
        frame.current?.style.setProperty(PANEL_WIDTH_VAR, `${next}px`);
      };
      const finish = (isCancel: boolean) => {
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        if (hasMoved) commit(next);
        else if (!isCancel) toggle();
      };
      const onUp = () => finish(false);
      const onCancel = () => finish(true);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    [width, frame, commit, toggle],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const step = event.key === "ArrowLeft" ? KEY_STEP_PX : event.key === "ArrowRight" ? -KEY_STEP_PX : 0;
      if (step === 0) return;
      event.preventDefault();
      commit(clampWidth(width + step, maxWidth()));
    },
    [width, commit],
  );

  return { isShown: isPhone ? isDrawerOpen : isOpen, isPhone, width, toggle, closeDrawer, edge: { onPointerDown, onKeyDown } };
}
