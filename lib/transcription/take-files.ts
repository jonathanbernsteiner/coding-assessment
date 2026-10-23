import { open } from "node:fs/promises";
import { join } from "node:path";
import type { RecordingStore } from "../storage/recording-store.ts";
import type { RecordingTrack } from "../walkthrough/schema.ts";
import { type MediaTools, MediaToolError, remuxWebm } from "./ffmpeg.ts";

/** Joins one track's chunks of a take, in order, into a file. False when there are none. */
async function joinChunks(recordings: RecordingStore, token: string, take: number, track: RecordingTrack, path: string): Promise<boolean> {
  const chunks = (await recordings.listChunks(token)).filter((chunk) => chunk.take === take && chunk.track === track);
  if (chunks.length === 0) return false;
  const file = await open(path, "w");
  try {
    for (const chunk of chunks) {
      const content = await recordings.getChunk(token, chunk);
      if (content === null) throw new MediaToolError(`Chunk ${chunk.seq} of the ${track} recording of take ${take} disappeared while reading`);
      await file.write(content);
    }
  } finally {
    await file.close();
  }
  return true;
}

/** One take's recordings as seekable local files; null for a track that was not recorded. */
export interface PreparedTake {
  readonly take: number;
  readonly screen: string | null;
  readonly camera: string | null;
}

async function prepareTrack(recordings: RecordingStore, tools: MediaTools, token: string, take: number, track: RecordingTrack, workDir: string) {
  const raw = join(workDir, `take-${take}-${track}-raw.webm`);
  if (!(await joinChunks(recordings, token, take, track, raw))) return null;
  const seekable = join(workDir, `take-${take}-${track}.webm`);
  await remuxWebm(tools, raw, seekable);
  return seekable;
}

/** Builds both tracks of a take in `workDir`. Throws MediaToolError when a recording is unreadable. */
export async function prepareTake(recordings: RecordingStore, tools: MediaTools, token: string, take: number, workDir: string): Promise<PreparedTake> {
  const [screen, camera] = await Promise.all([
    prepareTrack(recordings, tools, token, take, "screen", workDir),
    prepareTrack(recordings, tools, token, take, "camera", workDir),
  ]);
  return { take, screen, camera };
}
