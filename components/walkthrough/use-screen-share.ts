"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { openEntireScreen, stopStream } from "../../lib/media/devices.ts";
import { NotEntireScreenError, screenErrorMessage } from "../../lib/media/messages.ts";

/** Why the last share did not work: a window or tab instead of the entire screen, or any other failure. */
export type ShareProblem = { readonly kind: "single_window" } | { readonly kind: "failed"; readonly message: string };

export interface ScreenShare {
  readonly stream: MediaStream | null;
  readonly problem: ShareProblem | null;
  readonly isAsking: boolean;
  readonly share: () => void;
}

function problemOf(error: unknown): ShareProblem {
  return error instanceof NotEntireScreenError ? { kind: "single_window" } : { kind: "failed", message: screenErrorMessage(error) };
}

/**
 * The entire screen for the recording; a window or a tab is refused by its track's displaySurface.
 * `onEnded` fires when the candidate stops sharing in the browser bar.
 */
export function useScreenShare(onEnded: () => void): ScreenShare {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<ShareProblem | null>(null);
  const [isAsking, setAsking] = useState(false);
  const onEndedRef = useRef(onEnded);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => () => stopStream(streamRef.current), []);

  const share = useCallback(async () => {
    setAsking(true);
    setProblem(null);
    try {
      const next = await openEntireScreen();
      next.getVideoTracks()[0]?.addEventListener("ended", () => {
        streamRef.current = null;
        setStream(null);
        onEndedRef.current();
      }, { once: true });
      streamRef.current = next;
      setStream(next);
    } catch (caught: unknown) {
      setProblem(problemOf(caught));
    } finally {
      setAsking(false);
    }
  }, []);

  return { stream, problem, isAsking, share: () => void share() };
}
