import { link, mkdir, readdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inviteSchema, inviteTokenSchema, type Invite, type InviteStatus } from "../invite/schema.ts";
import { withFileLock } from "./file-lock.ts";
import { logError } from "../log.ts";
import { hasErrorCode } from "./fs-errors.ts";
import { InviteExistsError, type InviteRepository } from "./invite-repository.ts";

const INVITES_FOLDER = "invites";
const JSON_EXTENSION = ".json";
const JSON_INDENT = 2;

/** Tokens become file names, so anything but 64 hex characters is refused before touching disk. */
function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

function serialize(invite: Invite): string {
  return `${JSON.stringify(inviteSchema.parse(invite), null, JSON_INDENT)}\n`;
}

/**
 * Local dev store: one JSON file per invite under `<dataDir>/invites/`.
 * Writes go to a temp file and are renamed into place; saves hold a lock file per invite.
 */
export function createJsonFileInviteRepository(dataDir: string): InviteRepository {
  const folder = join(dataDir, INVITES_FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${JSON_EXTENSION}`);

  async function read(path: string): Promise<Invite | null> {
    try {
      return inviteSchema.parse(JSON.parse(await readFile(path, "utf8")));
    } catch (error: unknown) {
      if (hasErrorCode(error, "ENOENT")) return null;
      throw new Error(`Invite file ${path} is unreadable`, { cause: error });
    }
  }

  const tempPathOf = (path: string) => `${path}.${process.pid}.${Date.now()}.tmp`;

  async function write(invite: Invite): Promise<void> {
    const path = pathOf(invite.token);
    const tempPath = tempPathOf(path);
    await writeFile(tempPath, serialize(invite));
    await rename(tempPath, path);
  }

  /** Readers never see a half-written file: the full temp file is linked in, which fails if the name is taken. */
  async function writeNew(invite: Invite): Promise<void> {
    const path = pathOf(invite.token);
    const tempPath = tempPathOf(path);
    await writeFile(tempPath, serialize(invite));
    try {
      await link(tempPath, path);
    } finally {
      await unlink(tempPath);
    }
  }

  /** One broken file must not stop the auto-submit sweep for everybody else. */
  async function readForListing(path: string): Promise<Invite | null> {
    try {
      return await read(path);
    } catch (error: unknown) {
      logError(`Skip unreadable invite file ${path}`, error);
      return null;
    }
  }

  async function readAll(): Promise<readonly Invite[]> {
    const names = await readdir(folder).catch((error: unknown) => {
      if (hasErrorCode(error, "ENOENT")) return [];
      throw error;
    });
    const invites = await Promise.all(
      names.filter((name) => name.endsWith(JSON_EXTENSION)).map((name) => readForListing(join(folder, name))),
    );
    return invites.filter((invite): invite is Invite => invite !== null);
  }

  return {
    findByToken: async (token) => read(pathOf(token)),

    async create(invite) {
      await mkdir(folder, { recursive: true });
      try {
        await writeNew(invite);
      } catch (error: unknown) {
        if (hasErrorCode(error, "EEXIST")) throw new InviteExistsError("An invite with this token already exists");
        throw error;
      }
    },

    async save(next, expectedVersion) {
      const path = pathOf(next.token);
      return withFileLock(`${path}.lock`, async () => {
        const current = await read(path);
        if (current === null || current.version !== expectedVersion) return false;
        await write(next);
        return true;
      });
    },

    async listByStatus(statuses) {
      const wanted: readonly InviteStatus[] = statuses;
      return (await readAll()).filter((invite) => wanted.includes(invite.state.status));
    },

    listByEmail: async (email) => (await readAll()).filter((invite) => invite.email === email),

    delete: async (token) => rm(pathOf(token), { force: true }),
  };
}
