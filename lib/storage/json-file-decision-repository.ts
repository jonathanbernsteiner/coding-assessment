import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type DecisionRecord, decisionRecordSchema } from "../decisions/schema.ts";
import { logError } from "../log.ts";
import { checkedToken } from "./checked-token.ts";
import type { DecisionRepository } from "./decision-repository.ts";
import { withFileLock } from "./file-lock.ts";
import { hasErrorCode } from "./fs-errors.ts";

const DECISIONS_FOLDER = "decisions";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;

async function readDecision(path: string): Promise<DecisionRecord | null> {
  try {
    return decisionRecordSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw new Error(`Decision file ${path} is unreadable`, { cause: error });
  }
}

/** One broken file must not hide every other submission's decision. */
async function readForListing(path: string): Promise<DecisionRecord | null> {
  try {
    return await readDecision(path);
  } catch (error: unknown) {
    logError(`Skip unreadable decision file ${path}`, error);
    return null;
  }
}

async function writeDecision(path: string, record: DecisionRecord): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(record, null, JSON_INDENT)}\n`);
  await rename(tempPath, path);
}

const namesIn = (folder: string) =>
  readdir(folder).catch((error: unknown) => {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  });

/** Local dev store: one JSON file per submission under `<dataDir>/decisions/`, written under a lock file. */
export function createJsonFileDecisionRepository(dataDir: string): DecisionRepository {
  const folder = join(dataDir, DECISIONS_FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${JSON_EXTENSION}`);

  return {
    get: async (token) => readDecision(pathOf(token)),
    async list() {
      const names = (await namesIn(folder)).filter((name) => name.endsWith(JSON_EXTENSION));
      const records = await Promise.all(names.map((name) => readForListing(join(folder, name))));
      return records.filter((record): record is DecisionRecord => record !== null);
    },
    async save(record, expectedVersion) {
      const valid = decisionRecordSchema.parse(record);
      await mkdir(folder, { recursive: true });
      const path = pathOf(valid.token);
      return withFileLock(`${path}.lock`, async () => {
        const current = await readDecision(path);
        if ((current?.version ?? null) !== expectedVersion) return false;
        await writeDecision(path, valid);
        return true;
      });
    },
    deleteByToken: async (token) => rm(pathOf(token), { force: true }),
  };
}
