"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { formatSeconds } from "../../lib/walkthrough/timing.ts";
import { useCountdown } from "./use-countdown.ts";

/** The words beside the seconds while the breather runs. */
export const BREATHER_TEXT = "The next page opens in";

interface BreatherProps {
  readonly totalMs: number;
  /** Where the page moves on to by itself once the countdown is over. */
  readonly nextHref: string;
}

/**
 * "The next page opens in 46s", then the record page opens by itself. A countdown, not a button: the words and the seconds in mono over an accent line that runs down.
 */
export function Breather({ totalMs, nextHref }: BreatherProps) {
  const router = useRouter();
  const remainingMs = useCountdown(totalMs);
  const fraction = totalMs <= 0 ? 0 : remainingMs / totalMs;

  useEffect(() => {
    if (remainingMs === 0) router.push(nextHref);
  }, [remainingMs, router, nextHref]);

  return (
    <div className="breather" role="timer" aria-live="off">
      <p className="breather-line">
        <span>{BREATHER_TEXT}</span>
        <span className="breather-seconds">{formatSeconds(remainingMs)}</span>
      </p>
      <span className="breather-track" aria-hidden="true">
        <span className="breather-fill" style={{ transform: `scaleX(${fraction})` }} />
      </span>
    </div>
  );
}
