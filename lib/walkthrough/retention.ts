import type { Walkthrough } from "./schema.ts";

/** Walkthrough videos are deleted this many calendar months after they were recorded, unless Settings > Organisation says otherwise. */
export const RECORDING_RETENTION_MONTHS = 6;

function daysInUtcMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * The same UTC wall clock `months` calendar months before `now`. A day the target month
 * does not have is clamped to its last day (Aug 31 minus 6 months is Feb 28 or 29).
 */
export function retentionCutoff(now: Date, months: number = RECORDING_RETENTION_MONTHS): Date {
  const firstOfTarget = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1));
  const year = firstOfTarget.getUTCFullYear();
  const month = firstOfTarget.getUTCMonth();
  const day = Math.min(now.getUTCDate(), daysInUtcMonth(year, month));
  return new Date(
    Date.UTC(year, month, day, now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds()),
  );
}

/**
 * Recorded before the cutoff `months` back and not deleted yet. A recording made exactly at the
 * cutoff stays; with `months` null (Settings > Organisation, "Keep") nothing expires.
 */
export function isRecordingExpired(walkthrough: Walkthrough, now: Date, months: number | null = RECORDING_RETENTION_MONTHS): boolean {
  if (months === null) return false;
  return walkthrough.recordingDeletedAt === null && Date.parse(walkthrough.recordedAt) < retentionCutoff(now, months).getTime();
}
