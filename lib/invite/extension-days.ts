import { MAX_EXTENSION_DAYS, MIN_EXTENSION_DAYS } from "./schema.ts";

/** What the Extra days box holds as a number of days, or null when it is empty, not a whole number, or outside 1 to 30. */
export function parseExtensionDays(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= MIN_EXTENSION_DAYS && days <= MAX_EXTENSION_DAYS ? days : null;
}
