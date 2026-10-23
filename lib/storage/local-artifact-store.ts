import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inviteTokenSchema } from "../invite/schema.ts";
import { ARTIFACT_NAMES, type ArtifactStore } from "./artifact-store.ts";
import { hasErrorCode } from "./fs-errors.ts";

const SUBMISSIONS_FOLDER = "submissions";
const KNOWN_NAMES: ReadonlySet<string> = new Set(Object.values(ARTIFACT_NAMES));

/** Keys are `<token>/<name>`; both parts are checked so a key can never leave the folder. */
function parseKey(key: string): { readonly token: string; readonly name: string } {
  const [token = "", name = "", ...rest] = key.split("/");
  if (rest.length > 0 || !inviteTokenSchema.safeParse(token).success || !KNOWN_NAMES.has(name)) {
    throw new Error(`Not a submission artifact key: ${key}`);
  }
  return { token, name };
}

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
  };
}
