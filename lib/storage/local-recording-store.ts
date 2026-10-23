import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { type ChunkParams, chunkParamsSchema, RECORDING_TRACKS, type RecordingTrack } from "../walkthrough/schema.ts";
import { hasErrorCode } from "./fs-errors.ts";
import type { ChunkRef, RecordingStore } from "./recording-store.ts";

const RECORDINGS_FOLDER = "recordings";
const SEQ_DIGITS = 6;
const TAKE_FOLDER_PATTERN = /^take-(\d+)$/;
const CHUNK_FILE_PATTERN = new RegExp(`^(${RECORDING_TRACKS.join("|")})-(\\d{${SEQ_DIGITS}})\\.chunk$`);

/** Tokens and chunk numbers become paths: both are checked so nothing can leave the folder. */
function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

const takeFolder = (take: number) => `take-${take}`;
const chunkFile = (track: RecordingTrack, seq: number) => `${track}-${String(seq).padStart(SEQ_DIGITS, "0")}.chunk`;

async function namesIn(folder: string): Promise<readonly string[]> {
  try {
    return await readdir(folder);
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  }
}

function compareChunks(a: ChunkRef, b: ChunkRef): number {
  return a.take - b.take || a.track.localeCompare(b.track) || a.seq - b.seq;
}

/** Local dev store: `<dataDir>/recordings/<token>/take-<n>/<track>-<seq>.chunk`. */
export function createLocalRecordingStore(dataDir: string): RecordingStore {
  const root = join(dataDir, RECORDINGS_FOLDER);
  const folderOf = (token: string) => join(root, checkedToken(token));
  const pathOf = (token: string, chunk: ChunkParams) => {
    const { take, track, seq } = chunkParamsSchema.parse(chunk);
    return join(folderOf(token), takeFolder(take), chunkFile(track, seq));
  };

  async function listTake(token: string, folderName: string): Promise<readonly ChunkRef[]> {
    const take = Number(TAKE_FOLDER_PATTERN.exec(folderName)?.[1]);
    const folder = join(folderOf(token), folderName);
    const parsed = (await namesIn(folder)).map((name) => CHUNK_FILE_PATTERN.exec(name)).filter((match) => match !== null);
    return Promise.all(
      parsed.map(async ([name, track, seq]) => ({
        take,
        track: track as RecordingTrack,
        seq: Number(seq),
        bytes: (await stat(join(folder, name))).size,
      })),
    );
  }

  return {
    async putChunk(token, chunk, content) {
      const path = pathOf(token, chunk);
      await mkdir(join(folderOf(token), takeFolder(chunk.take)), { recursive: true });
      // A crash mid write must never leave a cut off chunk under the final name.
      const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tempPath, content);
      await rename(tempPath, path);
      return { ...chunk, bytes: content.byteLength };
    },

    async listChunks(token) {
      const takes = (await namesIn(folderOf(token))).filter((name) => TAKE_FOLDER_PATTERN.test(name));
      const chunks = (await Promise.all(takes.map((name) => listTake(token, name)))).flat();
      return [...chunks].sort(compareChunks);
    },

    async getChunk(token, chunk) {
      try {
        return await readFile(pathOf(token, chunk));
      } catch (error: unknown) {
        if (hasErrorCode(error, "ENOENT")) return null;
        throw error;
      }
    },

    async deleteRecording(token) {
      await rm(folderOf(token), { recursive: true, force: true });
    },
  };
}
