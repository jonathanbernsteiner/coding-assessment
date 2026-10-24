import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { logError } from "../log.ts";
import { withFileLock } from "../storage/file-lock.ts";
import { hasErrorCode } from "../storage/fs-errors.ts";
import type { ChallengeRepository } from "./repository.ts";
import { type Challenge, challengeIdSchema, challengeSchema } from "./schema.ts";

const CHALLENGES_FOLDER = "challenges";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;

/** Ids become file names, so anything but a well formed id is refused before it nears the disk. */
function checkedId(id: string): string {
  const parsed = challengeIdSchema.safeParse(id);
  if (!parsed.success) throw new Error("Refusing a challenge id that is not lower case letters, digits and dashes");
  return parsed.data;
}

async function readRecord(path: string): Promise<Challenge | null> {
  try {
    return challengeSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw new Error(`Challenge file ${path} is unreadable`, { cause: error });
  }
}

/** One broken file must not hide every other challenge. */
async function readForListing(path: string): Promise<Challenge | null> {
  try {
    return await readRecord(path);
  } catch (error: unknown) {
    logError(`Skip unreadable challenge file ${path}`, error);
    return null;
  }
}

async function writeRecord(path: string, challenge: Challenge): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(challengeSchema.parse(challenge), null, JSON_INDENT)}\n`);
  await rename(tempPath, path);
}

const namesIn = (folder: string) =>
  readdir(folder).catch((error: unknown) => {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  });

/** Local dev store: one JSON file per challenge under `<dataDir>/challenges/`, written under a lock file. */
export function createJsonFileChallengeRepository(dataDir: string): ChallengeRepository {
  const folder = join(dataDir, CHALLENGES_FOLDER);
  const pathOf = (id: string) => join(folder, `${checkedId(id)}${JSON_EXTENSION}`);

  return {
    get: async (id) => readRecord(pathOf(id)),
    async list() {
      const names = (await namesIn(folder)).filter((name) => name.endsWith(JSON_EXTENSION));
      const records = await Promise.all(names.map((name) => readForListing(join(folder, name))));
      return records.filter((record): record is Challenge => record !== null);
    },
    async save(challenge, expectedVersion) {
      const valid = challengeSchema.parse(challenge);
      await mkdir(folder, { recursive: true });
      const path = pathOf(valid.id);
      return withFileLock(`${path}.lock`, async () => {
        const current = await readRecord(path);
        if ((current?.version ?? null) !== expectedVersion) return false;
        await writeRecord(path, valid);
        return true;
      });
    },
    delete: async (id) => rm(pathOf(id), { force: true }),
  };
}
