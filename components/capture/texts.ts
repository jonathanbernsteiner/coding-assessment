/** What the Live activity panel says, in one place (its rows and honesty lines: lib/capture/texts.ts). */
import type { CaptureFilter } from "../../lib/capture/schema.ts";

export const CAPTURE_TEXT = {
  title: "Live activity",
  subtitle: "What happened in the workspace",
  map: "Activity map",
  zone: "PT",
  hourTicks: ["12 AM", "6 AM", "12 PM", "6 PM"],
  totals: { hours: "h", commits: "commits", prompts: "prompts", edits: "edits" },
  totalsHint: { hours: "Hours with any activity", commits: "Commits", prompts: "AI prompts", edits: "Files saved" },
  /** A count of a stream nothing was stored for: unknown, not 0 (its honesty line says why). */
  notStored: "—",
  notStoredHint: "Not stored for this submission",
  recent: "Recent activity",
  filters: { all: "All", prompt: "Prompts", commit: "Commits", command: "Commands", edit: "Edits", ai_write: "AI writes" } satisfies Readonly<Record<CaptureFilter, string>>,
  filtersLabel: "Show activity",
  infoLabel: "What each filter shows",
  info: "Prompts: typed into an AI tool. Commits: git commits. Commands: run in a terminal. Edits: files changed from the starter. AI writes: files an AI tool wrote.",
  cell: (day: string, hour: string, count: number) => `${day}, ${hour} PT: ${count} event${count === 1 ? "" : "s"}`,
  loading: "Reading the workspace…",
  failed: "Live activity could not be loaded. The next refresh tries again.",
  empty: "Nothing yet.",
  emptyFilter: "Nothing of this kind yet.",
  showAll: (count: number) => `Show all ${count}`,
  showFewer: "Show fewer",
  detail: "Capture detail",
  liveSource: "Live from the workspace, every 15 seconds. Times in PT.",
  storedSource: "As collected at submit. Times in PT.",
  updated: (time: string) => `Updated ${time}`,
  asSubmitted: (when: string) => `As submitted ${when}`,
} as const;

/** Hour labels for a cell's hint: "12 AM" to "11 PM". */
export function hourLabel(hour: number): string {
  const HALF_DAY = 12;
  const suffix = hour < HALF_DAY ? "AM" : "PM";
  const clock = hour % HALF_DAY === 0 ? HALF_DAY : hour % HALF_DAY;
  return `${clock} ${suffix}`;
}
