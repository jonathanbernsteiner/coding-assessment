"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { openEntireScreen, stopStream } from "../../lib/media/devices.ts";
import { screenErrorMessage } from "../../lib/media/messages.ts";

export interface ScreenShare {
  readonly stream: MediaStream | null;
  readonly error: string | null;
  readonly isAsking: boolean;
  readonly share: () => void;
}

/** The entire screen for the recording. `onEnded` fires when the candidate stops sharing in the browser bar. */
export function useScreenShare(onEnded: () => void): ScreenShare {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAsking, setAsking] = useState(false);
  const onEndedRef = useRef(onEnded);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => () => stopStream(streamRef.current), []);

  const share = useCallback(async () => {
    setAsking(true);
    setError(null);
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
      setError(screenErrorMessage(caught));
    } finally {
      setAsking(false);
    }
  }, []);

  return { stream, error, isAsking, share: () => void share() };
}
