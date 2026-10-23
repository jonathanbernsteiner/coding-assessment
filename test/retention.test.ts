import { describe, expect, it } from "vitest";
import { isRecordingExpired, RECORDING_RETENTION_MONTHS, retentionCutoff } from "../lib/walkthrough/retention.ts";
import type { Walkthrough } from "../lib/walkthrough/schema.ts";

const NOW = new Date("2026-10-23T09:30:00.000Z");

function recordedAt(iso: string, recordingDeletedAt: string | null = null): Walkthrough {
  return { status: "submitted", recordedAt: iso, submittedAt: iso, takes: [], questions: [], recordingDeletedAt };
}

describe("retention cutoff", () => {
  it("keeps recordings for six calendar months", () => {
    expect(RECORDING_RETENTION_MONTHS).toBe(6);
    expect(retentionCutoff(NOW).toISOString()).toBe("2026-04-23T09:30:00.000Z");
  });

  it("wraps into the previous year and clamps days the month does not have", () => {
    expect(retentionCutoff(new Date("2026-03-15T00:00:00.000Z")).toISOString()).toBe("2025-09-15T00:00:00.000Z");
    expect(retentionCutoff(new Date("2026-08-31T12:00:00.000Z")).toISOString()).toBe("2026-02-28T12:00:00.000Z");
    expect(retentionCutoff(new Date("2028-08-31T12:00:00.000Z")).toISOString()).toBe("2028-02-29T12:00:00.000Z");
  });

  it("expires only recordings older than the cutoff that are not deleted yet", () => {
    expect(isRecordingExpired(recordedAt("2026-04-23T09:29:59.999Z"), NOW)).toBe(true);
    expect(isRecordingExpired(recordedAt("2026-04-23T09:30:00.000Z"), NOW)).toBe(false);
    expect(isRecordingExpired(recordedAt("2026-01-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z"), NOW)).toBe(false);
  });
});
