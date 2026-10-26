import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { checkedToken } from "../storage/checked-token.ts";
import { hasErrorCode } from "../storage/fs-errors.ts";
import type { AiPromptsRepository } from "./repository.ts";
import { type AiPromptsRecord, aiPromptsRecordSchema } from "./schema.ts";
import { jsonText, writeFileAtomic } from "../storage/local-files.ts";

const FOLDER = "ai-prompts";
const JSON_EXTENSION = ".json";

async function readRecord(path: string): Promise<AiPromptsRecord | null> {
  try {
    return aiPromptsRecordSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw new Error(`AI prompts file ${path} is unreadable`, { cause: error });
  }
}

/** Local dev store: one JSON file per invite under `<dataDir>/ai-prompts/`, written whole and renamed into place. */
export function createJsonFileAiPromptsRepository(dataDir: string): AiPromptsRepository {
  const folder = join(dataDir, FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${JSON_EXTENSION}`);

  return {
    get: async (token) => readRecord(pathOf(token)),
    async save(record) {
      const valid = aiPromptsRecordSchema.parse(record);
      await mkdir(folder, { recursive: true });
      await writeFileAtomic(pathOf(valid.token), jsonText(valid));
    },
    delete: async (token) => rm(pathOf(token), { force: true }),
  };
}
