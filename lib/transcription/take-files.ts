import { join } from "node:path";
import type { ChunkRef, RecordingStore } from "../storage/recording-store.ts";
import type { RecordingTrack } from "../walkthrough/schema.ts";
import { MediaToolError, remuxWebm } from "./ffmpeg.ts";
import type { MediaHost } from "./media-host.ts";

/** Chunks downloaded at once while joining a track; each is a couple of seconds of video. */
const CHUNK_FETCH_WINDOW = 16;

/** Loads the items a window at a time and yields the results in order. */
export async function* loadInWindows<T, R>(items: readonly T[], load: (item: T) => Promise<R>, windowSize: number): AsyncGenerator<R> {
  for (let start = 0; start < items.length; start += windowSize) {
    yield* await Promise.all(items.slice(start, start + windowSize).map(load));
  }
}

function chunkContents(recordings: RecordingStore, token: string, chunks: readonly ChunkRef[]): AsyncGenerator<Buffer> {
  return loadInWindows(
    chunks,
    async (chunk) => {
      const content = await recordings.getChunk(token, chunk);
      if (content === null) {
        throw new MediaToolError(`Chunk ${chunk.seq} of the ${chunk.track} recording of take ${chunk.take} disappeared while reading`);
      }
      return content;
    },
    CHUNK_FETCH_WINDOW,
  );
}

/** One take's recordings as seekable files on the host; null for a track that was not recorded. */
export interface PreparedTake {
  readonly take: number;
  readonly screen: string | null;
  readonly camera: string | null;
}

interface TrackSource {
  readonly host: MediaHost;
  readonly recordings: RecordingStore;
  readonly token: string;
  readonly take: number;
  readonly workDir: string;
}

async function prepareTrack(source: TrackSource, chunks: readonly ChunkRef[], track: RecordingTrack): Promise<string | null> {
  const ofTrack = chunks.filter((chunk) => chunk.take === source.take && chunk.track === track);
  if (ofTrack.length === 0) return null;
  const raw = join(source.workDir, `take-${source.take}-${track}-raw.webm`);
  await source.host.writeJoined(raw, chunkContents(source.recordings, source.token, ofTrack));
  const seekable = join(source.workDir, `take-${source.take}-${track}.webm`);
  await remuxWebm(source.host.tools, raw, seekable);
  return seekable;
}

/** Builds both tracks of a take in `workDir` on the host. Throws MediaToolError when a recording is unreadable. */
export async function prepareTake(host: MediaHost, recordings: RecordingStore, token: string, take: number, workDir: string): Promise<PreparedTake> {
  const source = { host, recordings, token, take, workDir };
  const chunks = await recordings.listChunks(token);
  const [screen, camera] = await Promise.all([prepareTrack(source, chunks, "screen"), prepareTrack(source, chunks, "camera")]);
  return { take, screen, camera };
}
