"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IDLE_STATUS, type QueueStatus } from "../../lib/walkthrough/client/send-queue.ts";
import {
  createSessionController,
  type SessionController,
  type SessionStage,
} from "../../lib/walkthrough/client/session-controller.ts";
import type { Run } from "../../lib/walkthrough/sequence.ts";
import type { WalkthroughTiming } from "../../lib/walkthrough/timing.ts";
import { useFlushOnLeave } from "./use-flush-on-leave.ts";

/** How often the question timers are checked while recording. */
const SEQUENCE_TICK_MS = 250;
const BUSY_STAGES: ReadonlySet<SessionStage> = new Set(["starting", "recording", "finishing"]);

export interface WalkthroughSession {
  readonly controller: SessionController;
  readonly stage: SessionStage;
  readonly run: Run | null;
  /** Milliseconds into the current take, for the countdowns. */
  readonly clockMs: number;
  readonly uploads: QueueStatus;
  readonly sends: QueueStatus;
  readonly failure: string | null;
}

/** The session controller as React state, plus its timer and the leave-page warning. */
export function useWalkthroughSession(token: string, timing: WalkthroughTiming, onSubmitted: () => void): WalkthroughSession {
  const [stage, setStage] = useState<SessionStage>("idle");
  const [run, setRun] = useState<Run | null>(null);
  const [clockMs, setClockMs] = useState(0);
  const [uploads, setUploads] = useState<QueueStatus>(IDLE_STATUS);
  const [sends, setSends] = useState<QueueStatus>(IDLE_STATUS);
  const [failure, setFailure] = useState<string | null>(null);
  const onSubmittedRef = useRef(onSubmitted);
  const [controller] = useState(() =>
    createSessionController({
      token,
      timing,
      callbacks: {
        onStage: setStage,
        onRun: (next, ms) => {
          setRun(next);
          setClockMs(ms);
        },
        onFailure: setFailure,
        onUploads: setUploads,
        onSends: setSends,
        onSubmitted: () => onSubmittedRef.current(),
      },
    }),
  );

  useEffect(() => {
    onSubmittedRef.current = onSubmitted;
  }, [onSubmitted]);

  useEffect(() => {
    if (stage !== "recording") return;
    const timer = setInterval(() => controller.tick(), SEQUENCE_TICK_MS);
    return () => clearInterval(timer);
  }, [stage, controller]);

  useEffect(() => () => controller.dispose(), [controller]);
  useFlushOnLeave(stage === "recording", useCallback(() => controller.flush(), [controller]));

  useEffect(() => {
    if (!BUSY_STAGES.has(stage)) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stage]);

  return { controller, stage, run, clockMs, uploads, sends, failure };
}
