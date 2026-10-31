/**
 * The record page's layout limits: how wide the questions column at the right may
 * be, and where and how big the camera thumbnail may be. Pure, so the hooks stay thin and tested.
 */

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** The questions column: never narrower than this, so the ring, the question and the buttons fit. */
export const COLUMN_MIN_PX = 280;
const COLUMN_MAX_PX = 720;
/** The IDE always keeps the larger part of the window. */
const COLUMN_MAX_SHARE = 0.45;
/** First width: about a quarter of the window, 360 to 480 px, so a long question still fits at 1280x720. */
const COLUMN_DEFAULT_SHARE = 0.26;
const COLUMN_DEFAULT_MIN_PX = 360;
const COLUMN_DEFAULT_MAX_PX = 480;
/** One arrow key press on the divider; with Shift, four. */
const COLUMN_KEY_STEP_PX = 16;
const COLUMN_BIG_STEP_FACTOR = 4;

export const columnMaxPx = (viewportWidth: number) => Math.round(clamp(viewportWidth * COLUMN_MAX_SHARE, COLUMN_MIN_PX, COLUMN_MAX_PX));
export const clampColumn = (px: number, viewportWidth: number) => Math.round(clamp(px, COLUMN_MIN_PX, columnMaxPx(viewportWidth)));
export const defaultColumnPx = (viewportWidth: number) => clampColumn(clamp(viewportWidth * COLUMN_DEFAULT_SHARE, COLUMN_DEFAULT_MIN_PX, COLUMN_DEFAULT_MAX_PX), viewportWidth);

/**
 * The column's width after a key press on the divider, or null for a key it ignores. The column is at
 * the right, so ArrowLeft moves the divider left and widens it; Home and End go to the limits.
 */
export function columnAfterKey(key: string, isShift: boolean, current: number, viewportWidth: number): number | null {
  const step = COLUMN_KEY_STEP_PX * (isShift ? COLUMN_BIG_STEP_FACTOR : 1);
  switch (key) {
    case "ArrowLeft":
      return clampColumn(current + step, viewportWidth);
    case "ArrowRight":
      return clampColumn(current - step, viewportWidth);
    case "Home":
      return columnMaxPx(viewportWidth);
    case "End":
      return COLUMN_MIN_PX;
    default:
      return null;
  }
}

/** The camera thumbnail keeps the camera's 4:3. */
const THUMB_ASPECT = 4 / 3;
export const THUMB_DEFAULT_WIDTH = 176;
const THUMB_MIN_WIDTH = 128;
const THUMB_MAX_WIDTH = 560;
/** Never wider than half the window, never taller than the window. */
const THUMB_MAX_VIEWPORT_SHARE = 0.5;
/** The gap the thumbnail keeps to the window's edges. */
export const THUMB_EDGE_PX = 8;
/** Docked: bottom right of the questions column, over its buttons (16 px padding, 36 px button, 12 px gap). */
export const THUMB_DOCK_RIGHT_PX = 16;
export const THUMB_DOCK_BOTTOM_PX = 64;
/** Room the column keeps free above its buttons while the thumbnail is docked there: the thumbnail, 12 px under it, 4 px over it. */
const THUMB_DOCK_GAP_BELOW_PX = 12;
const THUMB_DOCK_GAP_ABOVE_PX = 4;
/** One arrow key press on the thumbnail; with Shift, four. Also the step of + and -. */
const THUMB_KEY_STEP_PX = 16;

export const thumbSize = (width: number): Size => ({ width, height: Math.round(width / THUMB_ASPECT) });
/** Where it starts, and where a double click or Home puts it back: docked, at the default size. */
export const DOCKED_THUMB: ThumbPlacement = { width: THUMB_DEFAULT_WIDTH, position: null };
export const dockReservePx = (size: Size) => size.height + THUMB_DOCK_GAP_BELOW_PX + THUMB_DOCK_GAP_ABOVE_PX;

export function clampThumbWidth(width: number, viewport: Size): number {
  const max = Math.min(THUMB_MAX_WIDTH, viewport.width * THUMB_MAX_VIEWPORT_SHARE, (viewport.height - 2 * THUMB_EDGE_PX) * THUMB_ASPECT);
  return Math.round(clamp(width, THUMB_MIN_WIDTH, max));
}

/** Keeps the whole thumbnail inside the window. */
export function clampPosition(position: Point, size: Size, viewport: Size): Point {
  return {
    x: Math.round(clamp(position.x, THUMB_EDGE_PX, viewport.width - size.width - THUMB_EDGE_PX)),
    y: Math.round(clamp(position.y, THUMB_EDGE_PX, viewport.height - size.height - THUMB_EDGE_PX)),
  };
}

/** Where the docked thumbnail is, so a move or a key press starts from there. */
export const dockedPosition = (size: Size, viewport: Size): Point => ({
  x: viewport.width - THUMB_DOCK_RIGHT_PX - size.width,
  y: viewport.height - THUMB_DOCK_BOTTOM_PX - size.height,
});

/** The thumbnail's width and where it is: `position` null while docked in the questions column. */
export interface ThumbPlacement {
  readonly width: number;
  readonly position: Point | null;
}

/** Dragged by (dx, dy) from where it was when the drag started. */
export function movedThumb(start: Point, width: number, delta: Point, viewport: Size): ThumbPlacement {
  return { width, position: clampPosition({ x: start.x + delta.x, y: start.y + delta.y }, thumbSize(width), viewport) };
}

/**
 * Resized from its top left corner by dx: the bottom right corner stays where it is (docked, the
 * column's corner holds it). A floating thumbnail is then kept inside the window.
 */
export function resizedThumb(start: ThumbPlacement, startPosition: Point, dx: number, viewport: Size): ThumbPlacement {
  const width = clampThumbWidth(start.width - dx, viewport);
  if (start.position === null) return { width, position: null };
  const before = thumbSize(start.width);
  const after = thumbSize(width);
  const corner = { x: startPosition.x + before.width - after.width, y: startPosition.y + before.height - after.height };
  return { width, position: clampPosition(corner, after, viewport) };
}

/** The window changed size: a floating thumbnail stays inside it, never larger than it allows. */
export function fitThumb(placement: ThumbPlacement, viewport: Size): ThumbPlacement {
  const width = clampThumbWidth(placement.width, viewport);
  if (placement.position === null) return { width, position: null };
  return { width, position: clampPosition(placement.position, thumbSize(width), viewport) };
}

const ARROWS: Readonly<Record<string, Point>> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/**
 * The keyboard on the thumbnail: the arrows move it (Shift: further), + and - resize it, Home puts it
 * back (docked, default size). Null for a key it ignores.
 */
export function thumbAfterKey(key: string, isShift: boolean, placement: ThumbPlacement, viewport: Size): ThumbPlacement | null {
  const step = THUMB_KEY_STEP_PX * (isShift ? COLUMN_BIG_STEP_FACTOR : 1);
  const size = thumbSize(placement.width);
  const position = placement.position ?? dockedPosition(size, viewport);
  const arrow = ARROWS[key];
  if (arrow !== undefined) return movedThumb(position, placement.width, { x: arrow.x * step, y: arrow.y * step }, viewport);
  if (key === "+" || key === "=") return resizedThumb(placement, position, -THUMB_KEY_STEP_PX, viewport);
  if (key === "-") return resizedThumb(placement, position, THUMB_KEY_STEP_PX, viewport);
  if (key === "Home") return DOCKED_THUMB;
  return null;
}
