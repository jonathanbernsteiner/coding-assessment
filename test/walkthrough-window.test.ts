/** The reopened window rule (lib/walkthrough/window.ts): open until 11:59 PM PT of its last day, expired after. */
import { describe, expect, it } from "vitest";
import { firstTakeAfter } from "../lib/walkthrough/progress.ts";
import { formatWindowEnd, isVideoExpired, isWalkthroughOpen, isWindowClosed, reopenWindowEnd, WINDOW_TEXT } from "../lib/walkthrough/window.ts";

const NOW = new Date("2026-10-24T16:00:00.000Z");
const reopen = { kind: "re_record" as const, until: "2026-10-30T06:59:59.000Z", reason: "retake", at: NOW.toISOString() };
const recording = { status: "recording" as const, recordedAt: NOW.toISOString(), submittedAt: null, takes: [], questions: [], recordingDeletedAt: null };

describe("the reopened window", () => {
  it("ends at 11:59 PM PT on the day the days land on", () => {
    expect(reopenWindowEnd(NOW, 5).toISOString()).toBe("2026-10-30T06:59:59.000Z");
    expect(formatWindowEnd({ until: reopenWindowEnd(NOW, 5).toISOString() })).toBe("Oct 29, 2026 at 11:59 PM PT");
    expect(reopenWindowEnd(NOW, 1).toISOString()).toBe("2026-10-26T06:59:59.000Z");
  });

  it("is open until then, closed after, and never limits a walkthrough nobody reopened", () => {
    expect(isWalkthroughOpen({ walkthrough: null, reopen: null }, NOW)).toBe(true);
    expect(isWalkthroughOpen({ walkthrough: null, reopen }, NOW)).toBe(true);
    expect(isWalkthroughOpen({ walkthrough: null, reopen }, new Date("2026-10-30T06:59:59.000Z"))).toBe(true);
    expect(isWalkthroughOpen({ walkthrough: null, reopen }, new Date("2026-10-30T07:00:00.000Z"))).toBe(false);
    expect(isWalkthroughOpen({ walkthrough: { ...recording, status: "submitted" }, reopen: null }, NOW)).toBe(false);
    expect(isWindowClosed({ reopen: null }, new Date("2099-01-01T00:00:00.000Z"))).toBe(false);
  });

  it("counts the video as expired only while it is still missing after the window", () => {
    const late = new Date("2026-11-01T00:00:00.000Z");
    expect(isVideoExpired({ walkthrough: null, reopen }, late)).toBe(true);
    expect(isVideoExpired({ walkthrough: recording, reopen }, late)).toBe(true);
    expect(isVideoExpired({ walkthrough: { ...recording, status: "submitted" }, reopen }, late)).toBe(false);
    expect(isVideoExpired({ walkthrough: null, reopen }, NOW)).toBe(false);
    expect(WINDOW_TEXT.closed(reopen)).toBe("The window to record your video walkthrough closed Oct 29, 2026 at 11:59 PM PT. The team will be in touch if they need anything else.");
  });

  it("numbers a fresh recording's takes after every archived take", () => {
    const take = (number: number) => ({ number, clientId: "00000000-0000-4000-8000-000000000001", startedAt: NOW.toISOString(), mimeTypes: { screen: "video/webm", camera: "video/webm" } });
    expect(firstTakeAfter([])).toBe(1);
    expect(firstTakeAfter([{ walkthrough: { takes: [take(1), take(2)] } }, { walkthrough: { takes: [take(3)] } }])).toBe(4);
  });
});
