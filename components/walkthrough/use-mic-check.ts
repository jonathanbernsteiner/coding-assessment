"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isSound } from "../../lib/media/level.ts";
import { canConfirm, type MicHealth, micHealth, type MicProblem, type TrackReading } from "../../lib/media/mic-health.ts";
import { MEDIA_MESSAGES } from "../../lib/media/messages.ts";
import type { CameraAndMic } from "./use-camera-and-mic.ts";

/** How often the check looks at the microphone's track and listens to it. */
const CHECK_TICK_MS = 100;
const NOT_OPEN: MicHealth = { isReady: false, alert: null };

export interface MicCheckState {
  /** A take is starting or recording. */
  readonly isRecording: boolean;
  /** A take is wanted now and waits only for the microphone. */
  readonly isStartWanted: boolean;
  /** The current question is in its answer phase. */
  readonly isAnswering: boolean;
}

export interface MicCheck {
  /** A take may start: the microphone is live and was heard, or the candidate said it works. */
  readonly isReady: boolean;
  /** What to tell the candidate at the microphone control; null when nothing. */
  readonly message: string | null;
  /** Offer "My microphone works": live, only not heard yet. */
  readonly canConfirm: boolean;
  readonly confirm: () => void;
  readonly retry: () => void;
}

function messageOf(problem: MicProblem | null, micOpenError: string | null): string | null {
  if (problem === null) return null;
  return problem === "no_microphone" && micOpenError !== null ? micOpenError : MEDIA_MESSAGES.micNotHeard;
}

/** performance.now() since `isOn` last turned true; null while it is false. */
function useSinceMs(isOn: boolean): number | null {
  const [since, setSince] = useState<number | null>(null);
  useEffect(() => setSince(isOn ? performance.now() : null), [isOn]);
  return since;
}

/**
 * The microphone check of the record page (lib/media/mic-health.ts): reads the microphone's track
 * and listens to the level meter's analyser a few times a second, holds the recording back until
 * the microphone is live and was heard (or the candidate says it works), and says right away when
 * it ends or goes quiet for long during an answer. Its state only changes when the verdict does.
 */
export function useMicCheck(media: CameraAndMic, { isRecording, isStartWanted, isAnswering }: MicCheckState): MicCheck {
  const { analyser, readMic, retryMic, micOpenError } = media;
  const [health, setHealth] = useState<MicHealth>(NOT_OPEN);
  const [confirmedAtMs, setConfirmedAtMs] = useState<number | null>(null);
  const answeringSinceMs = useSinceMs(isAnswering);
  const heardAtMs = useRef<number | null>(null);
  const opened = useRef<{ readonly track: TrackReading | null; readonly atMs: number }>({ track: null, atMs: 0 });

  useEffect(() => {
    const samples = analyser === null ? null : new Float32Array(analyser.fftSize);
    const check = () => {
      const nowMs = performance.now();
      if (analyser !== null && samples !== null) {
        analyser.getFloatTimeDomainData(samples);
        if (isSound(samples)) heardAtMs.current = nowMs;
      }
      const reading = readMic();
      if (reading !== null && reading.mic !== opened.current.track) opened.current = { track: reading.mic, atMs: nowMs };
      const next =
        reading === null
          ? NOT_OPEN
          : micHealth({ ...reading, openedAtMs: opened.current.atMs, heardAtMs: heardAtMs.current, confirmedAtMs, isStartWanted, isRecording, answeringSinceMs, nowMs });
      setHealth((previous) => (previous.isReady === next.isReady && previous.alert === next.alert ? previous : next));
    };
    check();
    const timer = setInterval(check, CHECK_TICK_MS);
    return () => clearInterval(timer);
  }, [analyser, readMic, confirmedAtMs, isStartWanted, isRecording, answeringSinceMs]);

  const confirm = useCallback(() => setConfirmedAtMs(performance.now()), []);
  return {
    isReady: health.isReady,
    message: messageOf(health.alert, micOpenError),
    canConfirm: canConfirm(health.alert),
    confirm,
    retry: retryMic,
  };
}
