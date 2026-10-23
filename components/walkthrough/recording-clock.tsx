import { formatElapsed } from "../../lib/walkthrough/timing.ts";

interface RecordingClockProps {
  /** Milliseconds since this take's recording started. */
  readonly elapsedMs: number;
}

/** Top right while recording: a red dot and the elapsed recording time. */
export function RecordingClock({ elapsedMs }: RecordingClockProps) {
  const elapsed = formatElapsed(elapsedMs);
  return (
    <div className="recording-clock" role="timer" aria-label={`Recording: ${elapsed}`}>
      <span className="recording-dot" aria-hidden="true" />
      <span>{elapsed}</span>
    </div>
  );
}
