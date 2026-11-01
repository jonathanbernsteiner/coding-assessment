/** The record page's layout limits: the questions column's width and the camera thumbnail's place and size. */
import { describe, expect, it } from "vitest";
import {
  clampColumn,
  clampPosition,
  COLUMN_MIN_PX,
  columnAfterKey,
  columnMaxPx,
  defaultColumnPx,
  dockReservePx,
  fitThumb,
  movedThumb,
  resizedThumb,
  THUMB_DEFAULT_WIDTH,
  thumbAfterKey,
  thumbSize,
} from "../lib/walkthrough/client/record-layout.ts";

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

describe("the questions column", () => {
  it("starts at about a quarter of the window (360 to 480 px), so the IDE gets the most room at every size", () => {
    expect(SIZES.map((size) => defaultColumnPx(size.width))).toEqual([360, 374, 480]);
    for (const size of SIZES) expect(defaultColumnPx(size.width)).toBeLessThan(size.width / 2);
  });

  it("stays between 280 px and 45 % of the window (at most 720 px)", () => {
    expect(clampColumn(100, 1440)).toBe(COLUMN_MIN_PX);
    expect(columnMaxPx(1280)).toBe(576);
    expect(columnMaxPx(1920)).toBe(720);
    expect(clampColumn(5_000, 1920)).toBe(720);
    // A window too narrow for the limits keeps the minimum.
    expect(columnMaxPx(500)).toBe(COLUMN_MIN_PX);
  });

  it("follows the keyboard on the divider: ArrowLeft widens, ArrowRight narrows, Shift for bigger steps, Home and End for the limits", () => {
    expect(columnAfterKey("ArrowLeft", false, 374, 1440)).toBe(390);
    expect(columnAfterKey("ArrowRight", false, 374, 1440)).toBe(358);
    expect(columnAfterKey("ArrowLeft", true, 374, 1440)).toBe(438);
    expect(columnAfterKey("Home", false, 374, 1440)).toBe(648);
    expect(columnAfterKey("End", false, 374, 1440)).toBe(COLUMN_MIN_PX);
    expect(columnAfterKey("ArrowRight", true, 290, 1440)).toBe(COLUMN_MIN_PX);
    expect(columnAfterKey("a", false, 374, 1440)).toBeNull();
  });
});

describe("the camera thumbnail", () => {
  const viewport = { width: 1440, height: 900 };

  it("is small and 4:3, and while docked the column keeps its room plus 12 px under it and 4 px over it", () => {
    expect(thumbSize(THUMB_DEFAULT_WIDTH)).toEqual({ width: 176, height: 132 });
    expect(dockReservePx(thumbSize(THUMB_DEFAULT_WIDTH))).toBe(148);
  });

  it("is dragged anywhere, but always stays inside the window", () => {
    expect(movedThumb({ x: 1248, y: 704 }, 176, { x: -800, y: -300 }, viewport)).toEqual({ width: 176, position: { x: 448, y: 404 } });
    expect(movedThumb({ x: 1248, y: 704 }, 176, { x: 900, y: 900 }, viewport)).toEqual({ width: 176, position: { x: 1256, y: 760 } });
    expect(clampPosition({ x: -50, y: -50 }, thumbSize(176), viewport)).toEqual({ x: 8, y: 8 });
  });

  it("is resized from its top left corner between 128 px and half the window, the bottom right corner held", () => {
    const floating = { width: 176, position: { x: 400, y: 300 } };
    expect(resizedThumb(floating, floating.position, -64, viewport)).toEqual({ width: 240, position: { x: 336, y: 252 } });
    expect(resizedThumb(floating, floating.position, 500, viewport).width).toBe(128);
    expect(resizedThumb(floating, floating.position, -2_000, viewport).width).toBe(560);
    expect(resizedThumb({ width: 176, position: { x: 8, y: 8 } }, { x: 8, y: 8 }, -2_000, { width: 800, height: 600 }).width).toBe(400);
    // Docked, the column's corner holds it: it stays docked.
    expect(resizedThumb({ width: 176, position: null }, { x: 1248, y: 704 }, -64, viewport)).toEqual({ width: 240, position: null });
  });

  it("stays inside a window that gets smaller", () => {
    expect(fitThumb({ width: 560, position: { x: 1000, y: 600 } }, { width: 1024, height: 700 })).toEqual({ width: 512, position: { x: 504, y: 308 } });
    expect(fitThumb({ width: 176, position: null }, { width: 1024, height: 700 })).toEqual({ width: 176, position: null });
  });

  it("follows the keyboard: arrows move it out of the dock, + and - resize, Home puts it back docked at the default size", () => {
    const docked = { width: 176, position: null };
    expect(thumbAfterKey("ArrowLeft", false, docked, viewport)).toEqual({ width: 176, position: { x: 1232, y: 704 } });
    expect(thumbAfterKey("ArrowUp", true, docked, viewport)).toEqual({ width: 176, position: { x: 1248, y: 640 } });
    expect(thumbAfterKey("+", false, docked, viewport)).toEqual({ width: 192, position: null });
    expect(thumbAfterKey("-", false, { width: 176, position: { x: 100, y: 100 } }, viewport)).toEqual({ width: 160, position: { x: 116, y: 112 } });
    expect(thumbAfterKey("Home", false, { width: 300, position: { x: 100, y: 100 } }, viewport)).toEqual({ width: THUMB_DEFAULT_WIDTH, position: null });
    expect(thumbAfterKey("x", false, docked, viewport)).toBeNull();
  });
});
