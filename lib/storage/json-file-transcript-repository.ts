import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { type TranscriptRecord, transcriptRecordSchema } from "../transcription/record.ts";
import { withFileLock } from "./file-lock.ts";
import { hasErrorCode } from "./fs-errors.ts";
import type { TranscriptRepository } from "./transcript-repository.ts";

const TRANSCRIPTS_FOLDER = "transcripts";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;

/** Tokens become file names, so anything but 64 hex characters is refused before touching disk. */
function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

async function readRecord(path: string): Promise<TranscriptRecord | null> {
  try {
    return transcriptRecordSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw new Error(`Transcript file ${path} is unreadable`, { cause: error });
  }
}

/** Readers never see a half-written file: the full temp file is renamed into place. */
async function writeRecord(path: string, record: TranscriptRecord): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(transcriptRecordSchema.parse(record), null, JSON_INDENT)}\n`);
  await rename(tempPath, path);
}

/** One broken file must not hide every other candidate's transcripts. */
async function readForListing(path: string): Promise<TranscriptRecord | null> {
  try {
    return await readRecord(path);
  } catch (error: unknown) {
    logError(`Skip unreadable transcript file ${path}`, error);
    return null;
  }
}

async function namesIn(folder: string): Promise<readonly string[]> {
  try {
    return await readdir(folder);
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  }
}

/** Local dev store: one JSON file per invite under `<dataDir>/transcripts/`, written under a lock file. */
export function createJsonFileTranscriptRepository(dataDir: string): TranscriptRepository {
  const folder = join(dataDir, TRANSCRIPTS_FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${JSON_EXTENSION}`);

  async function writeIf(next: TranscriptRecord, allowed: (current: TranscriptRecord | null) => boolean): Promise<boolean> {
    await mkdir(folder, { recursive: true });
    const path = pathOf(next.token);
    return withFileLock(`${path}.lock`, async () => {
      if (!allowed(await readRecord(path))) return false;
      await writeRecord(path, next);
      return true;
    });
  }

  return {
    get: async (token) => readRecord(pathOf(token)),
    async list() {
      const names = (await namesIn(folder)).filter((name) => name.endsWith(JSON_EXTENSION));
      const records = await Promise.all(names.map((name) => readForListing(join(folder, name))));
      return records.filter((record): record is TranscriptRecord => record !== null);
    },
    claim: (next, canReplace) => writeIf(next, canReplace),
    finish: (next) => writeIf(next, (current) => current !== null && current.runId === next.runId),
    delete: async (token) => rm(pathOf(token), { force: true }),
  };
}
