import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { inviteTokenSchema } from "../invite/schema.ts";
import { hasErrorCode } from "./fs-errors.ts";
import { type MediaStore, parseMediaKey as parseKey } from "./media-store.ts";

const MEDIA_FOLDER = "media";

/** Local dev store: `<dataDir>/media/<token>/<name>`. */
export function createLocalMediaStore(dataDir: string): MediaStore {
  const root = join(dataDir, MEDIA_FOLDER);
  const pathOf = (key: string) => {
    const { token, name } = parseKey(key);
    return join(root, token, name);
  };

  async function size(key: string): Promise<number | null> {
    try {
      return (await stat(pathOf(key))).size;
    } catch (error: unknown) {
      if (hasErrorCode(error, "ENOENT")) return null;
      throw error;
    }
  }

  return {
    async putFile(token, name, sourcePath) {
      const key = `${token}/${name}`;
      const path = pathOf(key);
      await mkdir(join(root, token), { recursive: true });
      // Copy, not rename: the source sits in a temp folder that may be on another disk.
      await copyFile(sourcePath, path);
      return { key, bytes: (await stat(path)).size };
    },

    size,

    async read(key) {
      try {
        return await readFile(pathOf(key));
      } catch (error: unknown) {
        if (hasErrorCode(error, "ENOENT")) return null;
        throw error;
      }
    },

    async stream(key, range) {
      if ((await size(key)) === null) return null;
      const file = createReadStream(pathOf(key), { start: range.start, end: range.end });
      return Readable.toWeb(file) as ReadableStream<Uint8Array>;
    },

    async deleteAll(token) {
      if (!inviteTokenSchema.safeParse(token).success) throw new Error("Refusing an invite token that is not 64 hex characters");
      await rm(join(root, token), { recursive: true, force: true });
    },

    // The reviewer route streams local files with byte ranges itself.
    playbackUrl: async () => null,
  };
}
