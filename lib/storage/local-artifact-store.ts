import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { type ArtifactStore, parseArtifactKey as parseKey, starterArchiveKey, uploadKey } from "./artifact-store.ts";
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
  const uploadPath = (uploadId: string) => join(dataDir, ...uploadKey(uploadId).split("/"));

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

    // Direct uploads: the local server takes the zip through its own route instead, but the finish
    // path works the same here (tests, and a file dropped under uploads/ by hand).
    signUpload: async () => null,
    getUpload: (uploadId) => readOrNull(uploadPath(uploadId)),
    async moveUploadToStarter(uploadId, challengeId) {
      const from = uploadPath(uploadId);
      const to = starterPath(challengeId);
      const { size } = await stat(from).catch(() => {
        throw new Error(`Upload ${uploadId} has no zip to move`);
      });
      await mkdir(dirname(to), { recursive: true });
      await rename(from, to);
      await rm(dirname(from), { recursive: true, force: true });
      return { key: starterArchiveKey(challengeId), bytes: size };
    },
    deleteUpload: async (uploadId) => rm(dirname(uploadPath(uploadId)), { recursive: true, force: true }),
  };
}
