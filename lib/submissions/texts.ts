/** What the Submissions lists' logic shows to the team, apart from the logic. Pure. */
import type { Flag } from "./params.ts";

/** The Filter's "Needs a nudge" choices (flags.ts). */
export const FLAG_LABELS: Readonly<Record<Flag, string>> = { deadline_24h: "Deadline < 24h", stale_5d: "Stale > 5d" };
