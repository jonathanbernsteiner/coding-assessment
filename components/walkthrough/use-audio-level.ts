"use client";

import { useEffect, useRef, useState } from "react";
import { isSound, meterLevel } from "../../lib/media/level.ts";
import type { AnalyserLike } from "../../lib/media/mic-router.ts";

const LEVEL_TICK_MS = 100;
/** Silence this long shows the "No sound?" hint. */
const SILENCE_HINT_MS = 4_000;

export interface AudioLevel {
  /** 0 to 1. */
  readonly level: number;
  readonly isSilent: boolean;
}

/**
 * The microphone level for the meter, read from the microphone router's analyser, which stays the
 * same node across a switch: the meter follows the new microphone by itself.
 */
export function useAudioLevel(analyser: AnalyserLike | null): AudioLevel {
  const [state, setState] = useState<AudioLevel>({ level: 0, isSilent: false });
  const lastSoundAt = useRef(0);

  useEffect(() => {
    if (analyser === null) return;
    const samples = new Float32Array(analyser.fftSize);
    lastSoundAt.current = performance.now();
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      if (isSound(samples)) lastSoundAt.current = performance.now();
      setState({ level: meterLevel(samples), isSilent: performance.now() - lastSoundAt.current > SILENCE_HINT_MS });
    }, LEVEL_TICK_MS);
    return () => clearInterval(timer);
  }, [analyser]);

  return state;
}
