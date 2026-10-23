import { type ChunkParams, RECORDING_TRACKS, type RecordingTrack } from "../walkthrough/schema.ts";

const SEQ_DIGITS = 6;
export const TAKE_FOLDER_PATTERN = /^take-(\d+)$/;
export const CHUNK_FILE_PATTERN = new RegExp(`^(${RECORDING_TRACKS.join("|")})-(\\d{${SEQ_DIGITS}})\\.chunk$`);

export const takeFolder = (take: number) => `take-${take}`;
export const chunkFile = (track: RecordingTrack, seq: number) => `${track}-${String(seq).padStart(SEQ_DIGITS, "0")}.chunk`;

/** One stored piece of a walkthrough recording. */
export interface ChunkRef extends ChunkParams {
  readonly bytes: number;
}

/**
 * Where walkthrough videos live, as the browser uploads them: a few seconds per chunk,
 * per take and track. Chunks of one take and track, joined in seq order, are one playable file.
 *
 * Local folder for dev (local-recording-store.ts); the private Supabase bucket when hosted
 * (supabase/recording-store.ts). Both lay chunks out as `<token>/take-<n>/<track>-<seq>.chunk`.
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

export function compareChunks(a: ChunkRef, b: ChunkRef): number {
  return a.take - b.take || a.track.localeCompare(b.track) || a.seq - b.seq;
}

/** The chunk behind a stored take folder and file name; null for anything else. */
export function chunkOf(folderName: string, fileName: string, bytes: number): ChunkRef | null {
  const take = TAKE_FOLDER_PATTERN.exec(folderName);
  const file = CHUNK_FILE_PATTERN.exec(fileName);
  if (take === null || file === null) return null;
  return { take: Number(take[1]), track: file[1] as RecordingTrack, seq: Number(file[2]), bytes };
}
