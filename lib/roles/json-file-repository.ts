import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { logError } from "../log.ts";
import { withFileLock } from "../storage/file-lock.ts";
import { hasErrorCode } from "../storage/fs-errors.ts";
import type { RoleRepository } from "./repository.ts";
import { type Role, roleIdSchema, roleSchema } from "./schema.ts";

const ROLES_FOLDER = "roles";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;

/** Ids become file names, so anything but a well formed id is refused before it nears the disk. */
function checkedId(id: string): string {
  const parsed = roleIdSchema.safeParse(id);
  if (!parsed.success) throw new Error("Refusing a role id that is not lower case letters, digits and dashes");
  return parsed.data;
}

async function readRecord(path: string): Promise<Role | null> {
  try {
    return roleSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw new Error(`Role file ${path} is unreadable`, { cause: error });
  }
}

/** One broken file must not hide every other role. */
async function readForListing(path: string): Promise<Role | null> {
  try {
    return await readRecord(path);
  } catch (error: unknown) {
    logError(`Skip unreadable role file ${path}`, error);
    return null;
  }
}

async function writeRecord(path: string, role: Role): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(roleSchema.parse(role), null, JSON_INDENT)}\n`);
  await rename(tempPath, path);
}

const namesIn = (folder: string) =>
  readdir(folder).catch((error: unknown) => {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw error;
  });

/** Local dev store: one JSON file per role under `<dataDir>/roles/`, written under a lock file. */
export function createJsonFileRoleRepository(dataDir: string): RoleRepository {
  const folder = join(dataDir, ROLES_FOLDER);
  const pathOf = (id: string) => join(folder, `${checkedId(id)}${JSON_EXTENSION}`);

  return {
    get: async (id) => readRecord(pathOf(id)),
    async list() {
      const names = (await namesIn(folder)).filter((name) => name.endsWith(JSON_EXTENSION));
      const records = await Promise.all(names.map((name) => readForListing(join(folder, name))));
      return records.filter((record): record is Role => record !== null);
    },
    async save(role, expectedVersion) {
      const valid = roleSchema.parse(role);
      await mkdir(folder, { recursive: true });
      const path = pathOf(valid.id);
      return withFileLock(`${path}.lock`, async () => {
        const current = await readRecord(path);
        if ((current?.version ?? null) !== expectedVersion) return false;
        await writeRecord(path, valid);
        return true;
      });
    },
    async delete(id, expectedVersion) {
      const path = pathOf(id);
      await mkdir(folder, { recursive: true });
      return withFileLock(`${path}.lock`, async () => {
        const current = await readRecord(path);
        if (current === null || current.version !== expectedVersion) return false;
        await rm(path);
        return true;
      });
    },
  };
}
