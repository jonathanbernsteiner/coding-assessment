"use client";

import { useEffect, useRef, useState } from "react";

const LEVEL_TICK_MS = 100;
const FFT_SIZE = 1024;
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

/** The microphone level for the meter. Reads the stream's audio, never changes it. */
export function useAudioLevel(stream: MediaStream | null): AudioLevel {
  const [state, setState] = useState<AudioLevel>({ level: 0, isSilent: false });
  const lastSoundAt = useRef(0);

  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (track === undefined || typeof AudioContext === "undefined") return;
    const context = new AudioContext();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = context.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    // Browsers keep an AudioContext suspended until the first click on the page.
    const resume = () => void context.resume();
    document.addEventListener("pointerdown", resume);
    lastSoundAt.current = performance.now();
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const level = Math.min(1, rms(samples) * LEVEL_GAIN);
      if (level >= SILENCE_LEVEL * LEVEL_GAIN) lastSoundAt.current = performance.now();
      setState({ level, isSilent: performance.now() - lastSoundAt.current > SILENCE_HINT_MS });
    }, LEVEL_TICK_MS);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerdown", resume);
      source.disconnect();
      void context.close();
    };
  }, [stream]);

  return state;
}
