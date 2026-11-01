/** The booting card's seconds: counted from the boot's start; nothing claims a phase or an estimate. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BootProgress } from "../components/boot-progress.tsx";
import { formatBootSeconds } from "../lib/invite/boot-progress.ts";

describe("the boot's progress", () => {
  it("counts whole seconds since the boot started", () => {
    expect(formatBootSeconds(999)).toBe("0s");
    expect(formatBootSeconds(39_400)).toBe("39s");
    // A server clock a little ahead of the boot's start never draws a negative counter.
    expect(formatBootSeconds(-500)).toBe("0s");
  });

  it("shows a running bar with no value and one plain line, never a phase or an estimate", () => {
    const html = renderToStaticMarkup(createElement(BootProgress, { startedAtMs: 1_000_000, serverNowMs: 1_004_000 }));
    expect(html).toContain('<span class="progress-indeterminate" role="progressbar" aria-label="Starting your workspace…"></span>');
    expect(html).not.toContain("aria-valuenow");
    expect(html).toContain('<p class="booting-step-line muted"><span>Setting up your workspace…</span><span class="booting-step-seconds">4s</span></p>');
    expect(html).not.toMatch(/usually|Pulling|Starting the editor|\d+ ?%/);
  });
});
