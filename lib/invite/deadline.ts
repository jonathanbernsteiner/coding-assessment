const DAY_MS = 86_400_000;
const SECOND_MS = 1_000;

export const INVITE_VALID_DAYS = 7;
export const DEADLINE_TIME_ZONE = "America/Los_Angeles";
/** Wall clock time of the deadline on its day, in DEADLINE_TIME_ZONE: 11:59 PM. */
const DEADLINE_WALL_CLOCK = { hour: 23, minute: 59, second: 59 } as const;
export const DEADLINE_TIME_LABEL = "11:59 PM PT";

interface ZonedParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const zonedFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DEADLINE_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

function zonedParts(date: Date): ZonedParts {
  const parts = Object.fromEntries(
    zonedFormatter.formatToParts(date).map((part) => [part.type, Number(part.value)]),
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/** How far the zone's wall clock is ahead of UTC at this instant (negative for PT). */
function zoneOffsetMs(date: Date): number {
  const p = zonedParts(date);
  const wallClockAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const wholeSeconds = Math.floor(date.getTime() / SECOND_MS) * SECOND_MS;
  return wallClockAsUtc - wholeSeconds;
}

/**
 * The invite deadline: 11:59 PM Pacific time on the day that is INVITE_VALID_DAYS after `now`
 * (that day as seen in Pacific time). Handles the PDT/PST switch.
 */
export function inviteDeadline(now: Date): Date {
  const target = zonedParts(new Date(now.getTime() + INVITE_VALID_DAYS * DAY_MS));
  const { hour, minute, second } = DEADLINE_WALL_CLOCK;
  const wallClockAsUtc = Date.UTC(target.year, target.month - 1, target.day, hour, minute, second);
  // Guess with the offset at the wall clock reading, then correct once with the offset at the guess.
  const guess = wallClockAsUtc - zoneOffsetMs(new Date(wallClockAsUtc));
  return new Date(wallClockAsUtc - zoneOffsetMs(new Date(guess)));
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DEADLINE_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Oct 30, 2026 at 11:59 PM PT" */
export function formatDeadline(deadline: Date): string {
  return `${dateFormatter.format(deadline)} at ${DEADLINE_TIME_LABEL}`;
}

export function isPastDeadline(deadlineIso: string, now: Date): boolean {
  return now.getTime() > Date.parse(deadlineIso);
}
