import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { ClientError, errorMessage } from "./errors.ts";

/** What the proxy needs at connect time, kept next to the alias's key. */
export interface Connection {
  readonly alias: string;
  /** wss:// URL of the workspace's SSH bridge. Secret: anyone with it reaches the workspace's sshd. */
  readonly bridgeUrl: string;
  readonly expiresAt: Date;
}

const PRIVATE_FILE_MODE = 0o600;
const PRIVATE_DIR_MODE = 0o700;

function parseConnection(raw: unknown): Connection {
  const value = raw as Record<string, unknown> | null;
  const { alias, bridgeUrl, expiresAt } = value ?? {};
  const expiry = typeof expiresAt === "string" ? new Date(expiresAt) : null;
  const isValid =
    typeof alias === "string" &&
    typeof bridgeUrl === "string" &&
    URL.canParse(bridgeUrl) &&
    new URL(bridgeUrl).protocol.startsWith("ws") &&
    expiry !== null &&
    !Number.isNaN(expiry.getTime());
  if (!isValid || expiry === null) throw new Error("connection.json is damaged");
  return { alias, bridgeUrl, expiresAt: expiry };
}

export async function readConnection(path: string): Promise<Connection> {
  const text = await readFile(path, "utf8").catch((error: unknown) => {
    throw new ClientError(`This workspace is not connected on this machine (${errorMessage(error)}). Run the connect command again.`);
  });
  return parseConnection(JSON.parse(text));
}

export async function writeConnection(path: string, connection: Connection): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: PRIVATE_DIR_MODE });
  const json = JSON.stringify({ ...connection, expiresAt: connection.expiresAt.toISOString() }, null, 2);
  await writeFile(path, `${json}\n`, { mode: PRIVATE_FILE_MODE });
}
