import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";

/** The clock the greeting follows: the app's one time zone (every other time in the app is Pacific). */
export const GREETING_TIME_ZONE = DEADLINE_TIME_ZONE;
const NOON = 12;
const EVENING = 18;

export const GREETINGS = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" } as const;

const hourFormatter = new Intl.DateTimeFormat("en-US", { timeZone: GREETING_TIME_ZONE, hour: "numeric", hourCycle: "h23" });
const dateFormatter = new Intl.DateTimeFormat("en-US", { timeZone: GREETING_TIME_ZONE, weekday: "long", month: "long", day: "numeric" });

/** "Good morning" before 12, "Good afternoon" until 18, "Good evening" after. */
export function greetingWordOf(now: Date): string {
  const hour = Number(hourFormatter.format(now));
  if (hour < NOON) return GREETINGS.morning;
  if (hour < EVENING) return GREETINGS.afternoon;
  return GREETINGS.evening;
}

/** "Good morning, Jordan", or just "Good morning" for the shared login. */
export function greetingOf(now: Date, firstName: string | null): string {
  const word = greetingWordOf(now);
  return firstName === null || firstName === "" ? word : `${word}, ${firstName}`;
}

/** "Saturday, October 24": the line above the greeting (the page sets it in capitals). */
export function dateLineOf(now: Date): string {
  return dateFormatter.format(now);
}
