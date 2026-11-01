/**
 * Whether the record page may trust the microphone with an answer. Pure: it reads the microphone's
 * own track, the track the recorder takes, Web Audio's state and when the level meter last heard
 * sound.
 *
 * Why: a whole walkthrough came in with camera and screen
 * but no sound track at all. Chrome's MediaRecorder leaves an ended microphone track out of the
 * file without a word, and a microphone routed through Web Audio (mic-router.ts) that dies leaves a
 * live but silent track. So a question only starts recording once the microphone is live and was
 * heard (or the candidate says it works), and while recording a microphone that ends, or goes
 * quiet for long during an answer, is said at once.
 */

/** No sound this long during an answer is said to the candidate: long enough to think, short enough to fix. */
export const LONG_SILENCE_MS = 15_000;

/** The parts of a MediaStreamTrack read here; the browser's tracks fit, tests pass their own. */
export interface TrackReading {
  readonly readyState: string;
  readonly enabled: boolean;
}

/** What the page has open right now. */
export interface MicReading {
  /** The microphone's own track; null when no microphone could be opened. */
  readonly mic: TrackReading | null;
  /** The track the recorder takes: Web Audio's output, or the microphone itself without Web Audio. */
  readonly recorded: TrackReading | null;
  /** False while Web Audio is not running: its track then records silence, or nothing at all. */
  readonly isAudioRunning: boolean;
}

/** One reading plus the clocks (performance.now() milliseconds) and what the page is doing. */
export interface MicFacts extends MicReading {
  /** When the current microphone track came in. */
  readonly openedAtMs: number;
  /** When the level meter last heard sound; null if never. */
  readonly heardAtMs: number | null;
  /** When the candidate last said the microphone works; null if never. */
  readonly confirmedAtMs: number | null;
  /** A take is wanted now (screen shared, camera on, explore over or Start clicked) but not running yet. */
  readonly isStartWanted: boolean;
  /** A take is starting or recording. */
  readonly isRecording: boolean;
  /** When the current answer phase began; null outside an answer. */
  readonly answeringSinceMs: number | null;
  readonly nowMs: number;
}

/**
 * no_microphone: none could be opened. ended: its track ended (unplugged, taken by the system).
 * suspended: Web Audio is not running. not_heard: live, but no sound since it opened and not
 * confirmed (before recording only). silent: nothing heard for LONG_SILENCE_MS of an answer.
 */
export type MicProblem = "no_microphone" | "ended" | "suspended" | "not_heard" | "silent";

export interface MicHealth {
  /** A take may start: the microphone is live and was heard or confirmed. */
  readonly isReady: boolean;
  /** What to tell the candidate now, at the microphone control; null when nothing. */
  readonly alert: MicProblem | null;
}

/** Said as soon as they happen, even before a take is wanted: the candidate can fix them while exploring. */
const HARD_PROBLEMS: ReadonlySet<MicProblem> = new Set(["no_microphone", "ended"]);

const isLive = (track: TrackReading | null) => track !== null && track.readyState === "live" && track.enabled;

function brokenProblem(reading: MicReading): MicProblem | null {
  if (reading.mic === null || reading.recorded === null) return "no_microphone";
  if (!isLive(reading.mic) || !isLive(reading.recorded)) return "ended";
  return reading.isAudioRunning ? null : "suspended";
}

/** Counted from the answer's start, the microphone's arrival or the last sound, whichever is latest. */
function isLongSilent(facts: MicFacts): boolean {
  if (facts.answeringSinceMs === null) return false;
  const since = Math.max(facts.answeringSinceMs, facts.openedAtMs, facts.heardAtMs ?? Number.NEGATIVE_INFINITY);
  return facts.nowMs - since >= LONG_SILENCE_MS;
}

/** Heard or confirmed since this microphone came in; an earlier one's sound does not count for it. */
function isVouchedFor(facts: MicFacts): boolean {
  const since = (atMs: number | null) => atMs !== null && atMs >= facts.openedAtMs;
  return since(facts.heardAtMs) || since(facts.confirmedAtMs);
}

export function micHealth(facts: MicFacts): MicHealth {
  const broken = brokenProblem(facts);
  if (facts.isRecording) return { isReady: broken === null, alert: broken ?? (isLongSilent(facts) ? "silent" : null) };
  const problem = broken ?? (isVouchedFor(facts) ? null : "not_heard");
  if (problem === null) return { isReady: true, alert: null };
  const isShown = facts.isStartWanted || HARD_PROBLEMS.has(problem);
  return { isReady: false, alert: isShown ? problem : null };
}

/** The candidate may say the microphone works only when it is live and simply was not heard yet. */
export function canConfirm(problem: MicProblem | null): boolean {
  return problem === "not_heard";
}
