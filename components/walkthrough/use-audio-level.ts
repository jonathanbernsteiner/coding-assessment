"use client";

import { useEffect, useRef, useState } from "react";
import type { AnalyserLike } from "../../lib/media/mic-router.ts";

const LEVEL_TICK_MS = 100;
/** Speech sits around 0.02 to 0.1 RMS; this gain puts it in the middle of the meter. */
const LEVEL_GAIN = 6;
/** Below this the meter counts as silent. */
const SILENCE_LEVEL = 0.02;
/** Silence this long shows the "No sound?" hint. */
const SILENCE_HINT_MS = 4_000;

export interface AudioLevel {
  /** 0 to 1. */
  readonly level: number;
  readonly isSilent: boolean;
}

function rms(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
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
      const level = Math.min(1, rms(samples) * LEVEL_GAIN);
      if (level >= SILENCE_LEVEL * LEVEL_GAIN) lastSoundAt.current = performance.now();
      setState({ level, isSilent: performance.now() - lastSoundAt.current > SILENCE_HINT_MS });
    }, LEVEL_TICK_MS);
    return () => clearInterval(timer);
  }, [analyser]);

  return state;
}
