/**
 * Live activity's numbers: the activity map (a row per day in PT, 24 hour cells shaded by how much
 * happened, the day's active hours, commits, prompts and edits), the count on each filter chip and the
 * rows a chip shows. Pure.
 */
import { DEADLINE_TIME_ZONE } from "../format/time-zone.ts";
import type { ActivityPoint } from "./events.ts";
import { CAPTURE_KINDS, type CaptureDay, type CaptureEvent, type CaptureFilter, type CaptureKind, HOURS_PER_DAY, MAX_LEVEL } from "./schema.ts";

const dayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const labelFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, weekday: "short", month: "short", day: "numeric" });

interface PtHour {
  /** "2026-10-25" */
  readonly day: string;
  /** 0 to 23 */
  readonly hour: number;
}

/** The PT day and hour of an instant. */
export function ptHourOf(at: string): PtHour {
  const parts = Object.fromEntries(dayFormatter.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % HOURS_PER_DAY };
}

/** "Sun, Oct 25" for a PT day key: noon of that day is safely inside it in any offset. */
export const dayLabelOf = (day: string): string => labelFormatter.format(new Date(`${day}T12:00:00-08:00`));

/** 0 for an empty hour, else 1 to MAX_LEVEL relative to the busiest hour of the whole map. */
export function levelOf(count: number, max: number): number {
  if (count <= 0 || max <= 0) return 0;
  return Math.min(MAX_LEVEL, Math.max(1, Math.ceil((count / max) * MAX_LEVEL)));
}

const countKind = (points: readonly ActivityPoint[], kind: CaptureKind) => points.filter((point) => point.kind === kind).length;

/** One row per day that saw anything, oldest first. */
export function activityDays(points: readonly ActivityPoint[]): readonly CaptureDay[] {
  const located = points.map((point) => ({ ...point, ...ptHourOf(point.at) }));
  const days = [...new Set(located.map((point) => point.day))].toSorted();
  const perDay = days.map((day) => {
    const own = located.filter((point) => point.day === day);
    const counts = Array.from({ length: HOURS_PER_DAY }, (_, hour) => own.filter((point) => point.hour === hour).length);
    return { day, own, counts };
  });
  const max = Math.max(0, ...perDay.flatMap(({ counts }) => counts));
  return perDay.map(({ day, own, counts }) => ({
    key: day,
    label: dayLabelOf(day),
    counts,
    levels: counts.map((count) => levelOf(count, max)),
    hours: counts.filter((count) => count > 0).length,
    commits: countKind(own, "commit"),
    prompts: countKind(own, "prompt"),
    edits: countKind(own, "edit"),
  }));
}

/** Rows per chip. */
export function rowCounts(rows: readonly CaptureEvent[]): Readonly<Record<CaptureKind, number>> {
  return Object.fromEntries(CAPTURE_KINDS.map((kind) => [kind, rows.filter((row) => row.kind === kind).length])) as Record<CaptureKind, number>;
}

export const totalOf = (counts: Readonly<Record<CaptureKind, number>>): number => CAPTURE_KINDS.reduce((sum, kind) => sum + counts[kind], 0);

export const filterRows = (rows: readonly CaptureEvent[], filter: CaptureFilter): readonly CaptureEvent[] => (filter === "all" ? rows : rows.filter((row) => row.kind === filter));
