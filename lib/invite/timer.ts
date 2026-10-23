/**
 * Timer maths for the assessment clock. Pure and free of Node imports,
 * so the browser countdown uses the same functions as the server.
 */
export const SECOND_MS = 1_000;
export const MINUTE_MS = 60 * SECOND_MS;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_MINUTE = 60;

export function endsAtMs(startedAtIso: string, timeLimitMs: number): number {
  return Date.parse(startedAtIso) + timeLimitMs;
}

/** Time left on the clock, never below zero. */
export function remainingMs(startedAtIso: string, now: Date, timeLimitMs: number): number {
  return Math.max(0, endsAtMs(startedAtIso, timeLimitMs) - now.getTime());
}

/** False while the clock has not started (startedAt is null until the first entry). */
export function isTimeUp(startedAtIso: string | null, now: Date, timeLimitMs: number): boolean {
  return startedAtIso !== null && remainingMs(startedAtIso, now, timeLimitMs) === 0;
}

export function formatRemaining(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / SECOND_MS);
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  return `${hours}h ${minutes}m ${seconds}s`;
}

/** "30 min" for the header line; short test limits read as "45 sec". */
export function formatTimeLimit(ms: number): string {
  if (ms % MINUTE_MS === 0) return `${ms / MINUTE_MS} min`;
  return `${Math.round(ms / SECOND_MS)} sec`;
}
