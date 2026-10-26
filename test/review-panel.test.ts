/** The review page's Feedback panel width. */
import { describe, expect, it } from "vitest";
import { clampWidth, isOverlayAt, MAIN_MIN_WIDTH, PANEL_MAX_WIDTH, PANEL_MIN_WIDTH } from "../components/review/use-review-panel.ts";

describe("clampWidth", () => {
  it("keeps the panel between its minimum and maximum, and under a smaller cap for a narrow window", () => {
    expect([PANEL_MIN_WIDTH, PANEL_MAX_WIDTH]).toEqual([300, 900]);
    expect(clampWidth(120)).toBe(300);
    expect(clampWidth(480.6)).toBe(481);
    expect(clampWidth(2_000)).toBe(900);
    expect(clampWidth(800, 700)).toBe(700);
  });
});

describe("isOverlayAt", () => {
  it("lays the panel over the page once the main column beside it would be under 640 px", () => {
    expect(MAIN_MIN_WIDTH).toBe(640);
    // 1024 px window, 224 px sidebar: 800 px for the page; a 440 px panel would leave 360.
    expect(isOverlayAt(800, 440)).toBe(true);
    expect(isOverlayAt(800, 300)).toBe(true);
    // 1440 px window: 1216 px for the page.
    expect(isOverlayAt(1216, 500)).toBe(false);
    expect(isOverlayAt(940, 300)).toBe(false);
  });
});
