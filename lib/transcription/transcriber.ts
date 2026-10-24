import type { TranscriptSegment } from "./types.ts";

export interface TranscriberResult {
  readonly text: string;
  /** Seconds since the start of the audio. */
  readonly segments: readonly TranscriptSegment[];
}

/** The seam to a speech-to-text provider; tests pass a fake. */
export interface Transcriber {
  readonly modelId: string;
  /**
   * Transcribes one answer's MP3 of `durationSeconds` length. `hint` is the challenge's
   * transcriptionHint: what the answers are about and the terms the model would otherwise mishear.
   */
  transcribe(audio: Buffer, fileName: string, durationSeconds: number, hint: string): Promise<TranscriberResult>;
}
