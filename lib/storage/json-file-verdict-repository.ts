import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { logError } from "../log.ts";
import { type Verdict, verdictSchema } from "../verdicts/schema.ts";
import { checkedToken } from "./checked-token.ts";
import { withFileLock } from "./file-lock.ts";
import { hasErrorCode } from "./fs-errors.ts";
import type { VerdictRepository } from "./verdict-repository.ts";

const VERDICTS_FOLDER = "verdicts";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;
const fileSchema = z.array(verdictSchema);

async function readVerdicts(path: string): Promise<readonly Verdict[]> {
  try {
    return fileSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw new Error(`Verdict file ${path} is unreadable`, { cause: error });
  }
}

/** One broken file must not hide every other submission's verdicts. */
async function readForListing(path: string): Promise<readonly Verdict[]> {
  try {
    return await readVerdicts(path);
  } catch (error: unknown) {
    logError(`Skip unreadable verdict file ${path}`, error);
    return [];
  }
}

async function writeVerdicts(path: string, verdicts: readonly Verdict[]): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(fileSchema.parse(verdicts), null, JSON_INDENT)}\n`);
  await rename(tempPath, path);
}

/** The stored list with `next` in its reviewer's place, or null when the compare and set fails. */
function replaced(stored: readonly Verdict[], next: Verdict, expectedVersion: number | null): readonly Verdict[] | null {
  const current = stored.find((verdict) => verdict.reviewer.id === next.reviewer.id) ?? null;
  if ((current?.version ?? null) !== expectedVersion) return null;
  return current === null ? [...stored, next] : stored.map((verdict) => (verdict === current ? next : verdict));
}

const namesIn = (folder: string) =>
  readdir(folder).catch((error: unknown) => {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  });

/** Local dev store: one JSON file per submission under `<dataDir>/verdicts/`, written under a lock file. */
export function createJsonFileVerdictRepository(dataDir: string): VerdictRepository {
  const folder = join(dataDir, VERDICTS_FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${JSON_EXTENSION}`);

  return {
    listByToken: async (token) => (await readVerdicts(pathOf(token))).toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    async list() {
      const names = (await namesIn(folder)).filter((name) => name.endsWith(JSON_EXTENSION));
      return (await Promise.all(names.map((name) => readForListing(join(folder, name))))).flat();
    },
    async save(verdict, expectedVersion) {
      const valid = verdictSchema.parse(verdict);
      await mkdir(folder, { recursive: true });
      const path = pathOf(valid.token);
      return withFileLock(`${path}.lock`, async () => {
        const next = replaced(await readVerdicts(path), valid, expectedVersion);
        if (next === null) return false;
        await writeVerdicts(path, next);
        return true;
      });
    },
    deleteByToken: async (token) => rm(pathOf(token), { force: true }),
  };
}
