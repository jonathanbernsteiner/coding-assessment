import { describe, expect, it } from "vitest";
import { clampWidth, PANEL_MAX_WIDTH, PANEL_MIN_WIDTH } from "../components/review/use-review-panel.ts";

describe("clampWidth", () => {
  it("keeps the panel between its minimum and maximum, and under a smaller cap for a narrow window", () => {
    expect([PANEL_MIN_WIDTH, PANEL_MAX_WIDTH]).toEqual([300, 900]);
    expect(clampWidth(120)).toBe(300);
    expect(clampWidth(480.6)).toBe(481);
    expect(clampWidth(2_000)).toBe(900);
    expect(clampWidth(800, 700)).toBe(700);
  });
});
