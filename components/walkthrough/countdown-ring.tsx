import { formatClock } from "../../lib/walkthrough/timing.ts";

const SIZE = 120;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const CENTER = SIZE / 2;

interface CountdownRingProps {
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly label: string;
}

/** The ring countdown: full at the start, empty at zero. */
export function CountdownRing({ remainingMs, totalMs, label }: CountdownRingProps) {
  const fraction = totalMs <= 0 ? 0 : Math.min(1, remainingMs / totalMs);
  return (
    <div className="ring" role="timer" aria-label={`${label}: ${formatClock(remainingMs)}`}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle className="ring-track" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={STROKE} />
        <circle
          className="ring-progress"
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          strokeWidth={STROKE}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
      </svg>
      <span className="ring-value">{formatClock(remainingMs)}</span>
    </div>
  );
}
