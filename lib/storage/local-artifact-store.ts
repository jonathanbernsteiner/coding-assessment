import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { type ArtifactStore, parseArtifactKey as parseKey } from "./artifact-store.ts";
import { hasErrorCode } from "./fs-errors.ts";

const SUBMISSIONS_FOLDER = "submissions";

/** Local dev store: `<dataDir>/submissions/<token>/<name>`. */
export function createLocalArtifactStore(dataDir: string): ArtifactStore {
  const root = join(dataDir, SUBMISSIONS_FOLDER);

  return {
    async put(token, name, content) {
      const key = `${token}/${name}`;
      parseKey(key);
      await mkdir(join(root, token), { recursive: true });
      await writeFile(join(root, token, name), content);
      return { key, bytes: content.byteLength };
    },

    async get(key) {
      const { token, name } = parseKey(key);
      try {
        return await readFile(join(root, token, name));
      } catch (error: unknown) {
        if (hasErrorCode(error, "ENOENT")) return null;
        throw error;
      }
    },

    async deleteAll(token) {
      if (!inviteTokenSchema.safeParse(token).success) throw new Error("Refusing an invite token that is not 64 hex characters");
      await rm(join(root, token), { recursive: true, force: true });
    },
  };
}
