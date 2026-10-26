/** What every local dev store does with its files: an atomic write, JSON as they all write it, a folder's names. */
import { readdir, rename, writeFile } from "node:fs/promises";
import { hasErrorCode } from "./fs-errors.ts";

const JSON_INDENT = 2;

/** A temp name next to `path`, unique per process and moment. */
export const tempPathOf = (path: string): string => `${path}.${process.pid}.${Date.now()}.tmp`;

/** Readers never see a half-written file: the full temp file is renamed into place. */
export async function writeFileAtomic(path: string, data: string | Uint8Array): Promise<void> {
  const tempPath = tempPathOf(path);
  await writeFile(tempPath, data);
  await rename(tempPath, path);
}

/** Indented JSON with a closing newline. */
export const jsonText = (value: unknown): string => `${JSON.stringify(value, null, JSON_INDENT)}\n`;

/** The names in a folder; none while the folder does not exist. */
export async function namesIn(folder: string): Promise<readonly string[]> {
  try {
    return await readdir(folder);
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  }
}
