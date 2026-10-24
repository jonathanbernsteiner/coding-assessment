import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { type ArtifactStore, parseArtifactKey as parseKey, starterArchiveKey } from "./artifact-store.ts";
import { hasErrorCode } from "./fs-errors.ts";

const SUBMISSIONS_FOLDER = "submissions";

async function readOrNull(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return null;
    throw error;
  }
}

/** Local dev store: `<dataDir>/submissions/<token>/<name>`, and `<dataDir>/starters/<id>/starter.zip` for uploaded challenges. */
export function createLocalArtifactStore(dataDir: string): ArtifactStore {
  const root = join(dataDir, SUBMISSIONS_FOLDER);
  const starterPath = (challengeId: string) => join(dataDir, ...starterArchiveKey(challengeId).split("/"));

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
      return readOrNull(join(root, token, name));
    },

    async deleteAll(token) {
      if (!inviteTokenSchema.safeParse(token).success) throw new Error("Refusing an invite token that is not 64 hex characters");
      await rm(join(root, token), { recursive: true, force: true });
    },

    async putStarter(challengeId, content) {
      const path = starterPath(challengeId);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content);
      return { key: starterArchiveKey(challengeId), bytes: content.byteLength };
    },
    getStarter: (challengeId) => readOrNull(starterPath(challengeId)),
    deleteStarter: async (challengeId) => rm(dirname(starterPath(challengeId)), { recursive: true, force: true }),
  };
}
