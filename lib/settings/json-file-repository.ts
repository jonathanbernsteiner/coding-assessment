import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { hasErrorCode } from "../storage/fs-errors.ts";
import { SETTINGS_KEYS, type SettingsKey, type SettingsRepository } from "./repository.ts";
import { jsonText, writeFileAtomic } from "../storage/local-files.ts";

const SETTINGS_FOLDER = "settings";

/** Keys become file names, so only the known ones get near the disk. */
function checkedKey(key: SettingsKey): SettingsKey {
  if (!SETTINGS_KEYS.includes(key)) throw new Error(`Unknown settings key "${String(key)}"`);
  return key;
}

/** Local dev store: `<dataDir>/settings/<key>.json`, written to a temp file and renamed into place. */
export function createJsonFileSettingsRepository(dataDir: string): SettingsRepository {
  const folder = join(dataDir, SETTINGS_FOLDER);
  const pathOf = (key: SettingsKey) => join(folder, `${checkedKey(key)}.json`);
  return {
    async read(key) {
      const path = pathOf(key);
      try {
        return JSON.parse(await readFile(path, "utf8")) as unknown;
      } catch (error: unknown) {
        if (hasErrorCode(error, "ENOENT")) return null;
        throw new Error(`Settings file ${path} is unreadable`, { cause: error });
      }
    },
    async write(key, data) {
      await mkdir(folder, { recursive: true });
      await writeFileAtomic(pathOf(key), jsonText(data));
    },
  };
}
