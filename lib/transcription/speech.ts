/**
 * Whether an answer's audio holds speech, judged from the loudness of its speech band per window
 * (speechBandLevelsDb in ffmpeg.ts) before anything goes to the transcriber: Whisper makes words
 * up for room noise ("Thank you for watching!"). Room noise stays close to its own floor, with
 * single window bumps; a voice, even a soft one, rises well above it for whole syllables.
 * Tuned on the room noise of a real test walkthrough (floor about -60 dB, bumps up to -43 dB in
 * the speech band) and on synthetic speech 20 dB quieter than a normal recording mixed into it.
 * Pure.
 */

/** The room's own noise: the level the quietest tenth of the windows stays under. */
const NOISE_FLOOR_SHARE = 0.1;
/** A window is voice when it is this far above the room's noise floor… */
const SPEECH_ABOVE_FLOOR_DB = 15;
/** …or at least this loud, whatever the floor (a steady loud voice raises the floor itself)… */
export const LOUD_SPEECH_DB = -30;
/** …and never when quieter than this, however quiet the room (digital silence has no floor). */
export const QUIETEST_SPEECH_DB = -60;
/** Voice windows count only in runs this long: a syllable spans several windows, a click one. */
const MIN_SYLLABLE_WINDOWS = 2;
/** Runs of voice in a string of window marks, "1" for a voice window and "0" for any other. */
const VOICE_RUN = new RegExp(`1{${MIN_SYLLABLE_WINDOWS},}`, "g");
/** Less voice than this in a whole answer is noise, not something said; a short "Finish." has about 0.4 s. */
export const MIN_SPEECH_SECONDS = 0.25;

/** The level that `share` of the windows stay under. */
function quantile(levels: readonly number[], share: number): number {
  const sorted = levels.toSorted((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * share)] ?? Number.NEGATIVE_INFINITY;
}

/** How loud a window must be to count as voice in this answer, in dB. */
export function voiceThresholdDb(levels: readonly number[]): number {
  const aboveFloor = quantile(levels, NOISE_FLOOR_SHARE) + SPEECH_ABOVE_FLOOR_DB;
  return Math.min(Math.max(aboveFloor, QUIETEST_SPEECH_DB), LOUD_SPEECH_DB);
}

/** Seconds of voice in an answer: windows above the threshold, in runs of at least a syllable. */
export function speechSeconds(levels: readonly number[], windowSeconds: number): number {
  const threshold = voiceThresholdDb(levels);
  const marks = levels.map((level) => (level >= threshold ? "1" : "0")).join("");
  const voiceWindows = (marks.match(VOICE_RUN) ?? []).reduce((sum, run) => sum + run.length, 0);
  return voiceWindows * windowSeconds;
}

/**
 * Quieter than this in every window is no microphone at all: digital silence, what a recording
 * holds when the microphone ended or was never fed in. A quiet room stays around -60 dB.
 */
export const NO_SIGNAL_DB = -90;

/** True when some window carries sound from a microphone, however quiet; false for digital silence. */
export function hasMicrophoneSignal(levels: readonly number[]): boolean {
  return levels.some((level) => level >= NO_SIGNAL_DB);
}

/** True when the answer holds enough voice to send it to the transcriber. */
export function hasSpeech(levels: readonly number[], windowSeconds: number): boolean {
  return speechSeconds(levels, windowSeconds) >= MIN_SPEECH_SECONDS;
}
