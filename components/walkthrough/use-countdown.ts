"use client";

import { useEffect, useState } from "react";

/** Countdowns redraw a few times a second so they never skip a visible second. */
const COUNTDOWN_TICK_MS = 250;

/** Time left of `totalMs`, counted from when the component mounted. Stops at zero. */
export function useCountdown(totalMs: number, isActive: boolean = true): number {
  const [remainingMs, setRemainingMs] = useState(totalMs);
  useEffect(() => {
    if (!isActive) return;
    const startedAt = performance.now();
    const tick = () => {
      const left = Math.max(0, totalMs - (performance.now() - startedAt));
      setRemainingMs(left);
      if (left === 0) clearInterval(timer);
    };
    const timer = setInterval(tick, COUNTDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, [totalMs, isActive]);
  return remainingMs;
}
