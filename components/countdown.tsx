"use client";

import { useEffect, useState } from "react";
import { formatRemaining, SECOND_MS } from "../lib/invite/timer.ts";
import { ClockIcon } from "./icons.tsx";

interface CountdownProps {
  /** When the clock hits zero, from the server's startedAt. */
  readonly endsAtMs: number;
  /** The server's time at render; corrects for a wrong clock on the candidate's machine. */
  readonly serverNowMs: number;
  readonly onElapsed: () => void;
}

/** "Time left 0h 30m 0s", driven by server times so reloads never reset it. */
export function Countdown({ endsAtMs, serverNowMs, onElapsed }: CountdownProps) {
  const [remaining, setRemaining] = useState(Math.max(0, endsAtMs - serverNowMs));

  useEffect(() => {
    const skewMs = serverNowMs - Date.now();
    const tick = () => {
      const left = Math.max(0, endsAtMs - (Date.now() + skewMs));
      setRemaining(left);
      if (left === 0) {
        clearInterval(timer);
        onElapsed();
      }
    };
    const timer = setInterval(tick, SECOND_MS);
    tick();
    return () => clearInterval(timer);
  }, [endsAtMs, serverNowMs, onElapsed]);

  return <ClockFace remainingMs={remaining} />;
}

/**
 * "Time left 0h 30m 0s": a badge floating at the top right of the page.
 * Standing still before the first entry.
 */
export function ClockFace({ remainingMs }: { readonly remainingMs: number }) {
  return (
    <div className="timer-badge" role="timer" aria-live="off">
      <ClockIcon />
      <span className="timer-label">Time left</span>
      <span className="timer-value">{formatRemaining(remainingMs)}</span>
    </div>
  );
}
