/** Where an open menu goes on the screen, next to its trigger and always inside the viewport. Pure. */

/** Where the list opens: below the trigger at its right edge (cards, rows), below it at its left edge (a Select's options) or above it at the left (the sidebar's user row). */
export type MenuPlacement = "bottom-end" | "bottom-start" | "top-start";

export interface TriggerBox {
  readonly top: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

export interface MenuSize {
  readonly width: number;
  readonly height: number;
}

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface MenuPosition {
  readonly top: number;
  readonly left: number;
}

/** How far the list sits from its trigger: 4 px under a card or row's "…" and under a Select, 8 px above the sidebar's user row. */
const GAP_PX: Readonly<Record<MenuPlacement, number>> = { "bottom-end": 4, "bottom-start": 4, "top-start": 8 };
/** The list never comes closer to the screen's edge than this. */
export const EDGE_PX = 8;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Below the trigger at its right or left edge, or above it at its left; the other side when that one
 * has no room, and clamped inside the viewport either way (a phone's row menu would otherwise push the page wider).
 */
export function placeMenu(trigger: TriggerBox, menu: MenuSize, viewport: Viewport, placement: MenuPlacement): MenuPosition {
  const gap = GAP_PX[placement];
  const below = trigger.bottom + gap;
  const above = trigger.top - gap - menu.height;
  const fitsBelow = below + menu.height <= viewport.height - EDGE_PX;
  const fitsAbove = above >= EDGE_PX;
  const prefersBelow = placement !== "top-start";
  const top = prefersBelow ? (fitsBelow || !fitsAbove ? below : above) : fitsAbove || !fitsBelow ? above : below;
  const left = placement === "bottom-end" ? trigger.right - menu.width : trigger.left;
  return {
    top: clamp(top, EDGE_PX, viewport.height - EDGE_PX - menu.height),
    left: clamp(left, EDGE_PX, viewport.width - EDGE_PX - menu.width),
  };
}
