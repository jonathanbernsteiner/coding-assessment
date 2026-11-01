/** The microphone's loudness as the record page reads it from Web Audio's analyser. Pure. */

/** Speech sits around 0.02 to 0.1 RMS; this gain puts it in the middle of the meter. */
const LEVEL_GAIN = 6;
/** RMS below this is no sound: a quiet room stays under it, a voice goes over it. */
const SOUND_RMS = 0.02;

/** Root mean square of one window of samples, 0 to 1. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}

/** The meter's reading for one window: 0 to 1. */
export function meterLevel(samples: Float32Array): number {
  return Math.min(1, rms(samples) * LEVEL_GAIN);
}

/** True when the window holds sound (a voice), not just the room. */
export function isSound(samples: Float32Array): boolean {
  return rms(samples) >= SOUND_RMS;
}
