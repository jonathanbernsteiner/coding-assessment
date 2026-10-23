const SECONDS_PER_MINUTE = 60;
const PAD = 2;

/** "1:24": whole seconds, rounded down, as transcripts show the moment a segment starts. */
export function formatTimestamp(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(whole / SECONDS_PER_MINUTE)}:${String(whole % SECONDS_PER_MINUTE).padStart(PAD, "0")}`;
}
