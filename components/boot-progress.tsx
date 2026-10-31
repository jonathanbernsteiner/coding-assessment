"use client";

import { useEffect, useState } from "react";
import { formatBootSeconds } from "../lib/invite/boot-progress.ts";
import { SECOND_MS } from "../lib/invite/timer.ts";
import { CANDIDATE_TEXT } from "./candidate-texts.ts";

/** When the boot started, so a reload keeps counting from there. */
export interface BootClock {
  /** The invite's booting.since; absent right after the Boot click, which counts from the mount. */
  readonly startedAtMs?: number;
  /** The server's time at render; corrects for a wrong clock on the candidate's machine. */
  readonly serverNowMs?: number;
}

function initialElapsedMs({ startedAtMs, serverNowMs }: BootClock): number {
  return startedAtMs === undefined || serverNowMs === undefined ? 0 : Math.max(0, serverNowMs - startedAtMs);
}

/** Milliseconds since the boot started, ticking every second; the first render matches the server's. */
function useBootElapsedMs(clock: BootClock): number {
  const { startedAtMs, serverNowMs } = clock;
  const [elapsedMs, setElapsedMs] = useState(() => initialElapsedMs(clock));
  useEffect(() => {
    const mountedAtMs = Date.now();
    const skewMs = serverNowMs === undefined ? 0 : serverNowMs - mountedAtMs;
    const startMs = startedAtMs ?? mountedAtMs + skewMs;
    const tick = () => setElapsedMs(Math.max(0, Date.now() + skewMs - startMs));
    const timer = setInterval(tick, SECOND_MS);
    tick();
    return () => clearInterval(timer);
  }, [startedAtMs, serverNowMs]);
  return elapsedMs;
}

/**
 * Step 1 while booting: a plain running bar (it only says "working": the boot reports no progress)
 * over one line with the seconds since the boot started at the right. No phase, no estimate.
 */
export function BootProgress(clock: BootClock) {
  const elapsedMs = useBootElapsedMs(clock);
  return (
    <div className="booting-step">
      <span className="progress-indeterminate" role="progressbar" aria-label={CANDIDATE_TEXT.workspaceStarting} />
      <p className="booting-step-line muted">
        <span>{CANDIDATE_TEXT.bootLine}</span>
        <span className="booting-step-seconds">{formatBootSeconds(elapsedMs)}</span>
      </p>
    </div>
  );
}
