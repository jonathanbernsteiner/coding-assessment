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
   * Transcribes one answer's MP3 of `durationSeconds` length from the audio alone. No prompt, no
   * challenge context: whatever the model is given, it can write into a quiet answer as if said.
   */
  transcribe(audio: Buffer, fileName: string, durationSeconds: number): Promise<TranscriberResult>;
}
