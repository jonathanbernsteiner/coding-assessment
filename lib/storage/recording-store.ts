import type { ChunkParams } from "../walkthrough/schema.ts";

/** One stored piece of a walkthrough recording. */
export interface ChunkRef extends ChunkParams {
  readonly bytes: number;
}

/**
 * Where walkthrough videos live, as the browser uploads them: a few seconds per chunk,
 * per take and track. Chunks of one take and track, joined in seq order, are one playable file.
 *
 * Local folder for dev (local-recording-store.ts). Seam for Vercel Blob: store each chunk at
 * `recordings/<token>/take-<n>/<track>-<seq>.chunk` with put(..., { access: "private",
 * addRandomSuffix: false, allowOverwrite: true }), list({ prefix: "recordings/<token>/" }) for
 * listChunks, and del() on the listed URLs for deleteRecording. Pick it in stores.ts.
 */
export interface RecordingStore {
  /** Writes one chunk. Sending the same chunk again replaces it, so upload retries are safe. */
  putChunk(token: string, chunk: ChunkParams, content: Buffer): Promise<ChunkRef>;
  /** Every chunk of an invite, ordered by take, track and seq. Empty when nothing was recorded. */
  listChunks(token: string): Promise<readonly ChunkRef[]>;
  /** Returns null when the chunk is not stored. */
  getChunk(token: string, chunk: ChunkParams): Promise<Buffer | null>;
  /** Removes every chunk of an invite. Safe to call when there is nothing stored. */
  deleteRecording(token: string): Promise<void>;
}
