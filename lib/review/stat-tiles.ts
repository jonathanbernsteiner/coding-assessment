/**
 * Commits, Files touched, Session, Walkthrough answers and Submitted. The rules: commits made
 * after the start only, files changed against the starter, the session from start to submit in minutes, and
 * a number with no data is left out, never a "—". Pure.
 */
import { formatTimeLimit } from "../invite/timer.ts";
import { formatDate, formatTime } from "../format/dates.ts";
import type { AnswerCount } from "./overview-stats.ts";
import { AI_PROMPTS_STAT_LABEL, type PromptsStat } from "./prompts-view.ts";
import type { SessionFacts } from "./session-facts.ts";
import { TILE_TEXT } from "./texts.ts";

/** In display order: the AI prompts number first. */
const STAT_TILE_IDS = ["prompts", "commits", "files", "session", "answers", "submitted"] as const;
export type StatTileId = (typeof STAT_TILE_IDS)[number];

export interface StatTile {
  readonly id: StatTileId;
  readonly label: string;
  /** The big line: "4", "28m", "7/7", "Oct 25". */
  readonly value: string;
  /** The small line: "this session", "of 30 min", "10:57 AM PDT". */
  readonly sub: string | null;
}

export interface TileInputs {
  /** Null when the git log is missing or unreadable (lib/review/overview-stats.ts commitCount). */
  readonly commits: number | null;
  /** Null before a submit or when the submitted repo could not be read. */
  readonly filesTouched: number | null;
  readonly facts: SessionFacts;
  /** When the workspace came up ("Assessment started"), from the history; null when not logged. */
  readonly bootedAt: string | null;
  /** Null before the submit; `isVideoMissing` while the walkthrough is not in. */
  readonly answers: (AnswerCount & { readonly isVideoMissing?: boolean }) | null;
  /** The candidate's AI prompts (lib/review/prompts-view.ts aiPromptsStat); null when none were collected. */
  readonly aiPrompts?: PromptsStat | null;
  readonly now: Date;
}

const MINUTE_MS = 60_000;

/** "28m", "71m"; "<1m" under a minute. */
export const formatSessionMinutes = (ms: number): string => (ms < MINUTE_MS ? TILE_TEXT.underAMinute : `${Math.round(ms / MINUTE_MS)}m`);

const countTile = (id: StatTileId, label: string, count: number | null, sub: string): readonly StatTile[] => (count === null ? [] : [{ id, label, value: String(count), sub }]);

/**
 * From the clock's start (the first entry into the workspace) to the submit, or to now while the clock
 * runs. A candidate who submitted without ever opening the workspace is measured from "Assessment
 * started" (the workspace came up) and says so.
 */
/**
 * "of 30 min" once submitted, "running" while the clock runs, "time up" once the whole limit is used without a
 * submit yet (never "30m of 30 min, running"), "stopped when withdrawn" for a withdrawn candidate.
 */
function sessionSub(facts: SessionFacts, limit: string): string {
  if (facts.submittedAt !== null) return TILE_TEXT.sessionOf(limit);
  if ((facts.stoppedAt ?? null) !== null) return TILE_TEXT.sessionStopped(limit);
  return facts.timeUsedMs !== null && facts.timeUsedMs >= facts.timeLimitMs ? TILE_TEXT.sessionTimeUp(limit) : TILE_TEXT.sessionRunning(limit);
}

function sessionTile({ facts, bootedAt, now }: TileInputs): readonly StatTile[] {
  const limit = formatTimeLimit(facts.timeLimitMs);
  const base = { id: "session", label: TILE_TEXT.session } as const;
  if (facts.timeUsedMs !== null) return [{ ...base, value: formatSessionMinutes(facts.timeUsedMs), sub: sessionSub(facts, limit) }];
  if (facts.submittedAt === null || bootedAt === null) return [];
  const ms = Math.max(0, Math.min(Date.parse(facts.submittedAt), now.getTime()) - Date.parse(bootedAt));
  return [{ ...base, value: formatSessionMinutes(ms), sub: TILE_TEXT.neverOpened }];
}

function submittedTile(facts: SessionFacts): readonly StatTile[] {
  if (facts.submittedAt === null) return [];
  const clock = formatTime(facts.submittedAt);
  return [{ id: "submitted", label: TILE_TEXT.submitted, value: formatDate(facts.submittedAt), sub: facts.submittedByTimeUp ? `${clock}, ${TILE_TEXT.timeRanOut}` : clock }];
}

/** The numbers that have data, in this order. */
export function statTiles(inputs: TileInputs): readonly StatTile[] {
  const { commits, filesTouched, answers, facts, aiPrompts = null } = inputs;
  return [
    ...(aiPrompts === null ? [] : [{ id: "prompts" as const, label: AI_PROMPTS_STAT_LABEL, value: aiPrompts.value, sub: aiPrompts.sub }]),
    ...countTile("commits", TILE_TEXT.commits, commits, TILE_TEXT.commitsSub),
    ...countTile("files", TILE_TEXT.files, filesTouched, TILE_TEXT.filesSub),
    ...sessionTile(inputs),
    ...(answers === null ? [] : [{ id: "answers" as const, label: TILE_TEXT.answers, value: TILE_TEXT.answersOf(answers.answered, answers.total), sub: answers.isVideoMissing === true ? TILE_TEXT.videoMissing : TILE_TEXT.accountedFor }]),
    ...submittedTile(facts),
  ];
}
