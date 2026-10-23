import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { EXPIRY_GRACE_MS } from "./constants.ts";
import { aliasPaths, type ClientPaths } from "./paths.ts";
import { type HostEntry, markedBlocks, removeBlock, upsertBlock } from "./ssh-config.ts";

const SSH_DIR_MODE = 0o700;
const SSH_CONFIG_MODE = 0o600;

async function readConfig(path: string): Promise<string> {
  return readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "";
    throw new Error(`Could not read your SSH config ${path}: ${error.message}`, { cause: error });
  });
}

/** Rewrites the file in place (keeps its mode and a symlinked config); creates it private when missing. */
async function writeConfig(path: string, before: string, after: string): Promise<void> {
  if (after === before) return;
  await mkdir(dirname(path), { recursive: true, mode: SSH_DIR_MODE });
  await writeFile(path, after, { mode: SSH_CONFIG_MODE });
}

export async function addHost(paths: ClientPaths, entry: HostEntry): Promise<void> {
  const before = await readConfig(paths.sshConfig);
  await writeConfig(paths.sshConfig, before, upsertBlock(before, entry));
}

/** Removes the alias's block and its keys. */
export async function removeHost(paths: ClientPaths, alias: string): Promise<void> {
  const before = await readConfig(paths.sshConfig);
  const after = removeBlock(before, alias);
  await writeConfig(paths.sshConfig, before, after);
  await rm(aliasPaths(paths, alias).dir, { recursive: true, force: true });
  if (markedBlocks(after).length === 0) await rm(paths.stateDir, { recursive: true, force: true });
}

export async function connectedAliases(paths: ClientPaths): Promise<readonly string[]> {
  return markedBlocks(await readConfig(paths.sshConfig)).map((block) => block.alias);
}

/** Removes every block whose time is up. One at a time: each removal rewrites the same file. */
export async function removeExpiredHosts(paths: ClientPaths, now: Date): Promise<readonly string[]> {
  const expired = markedBlocks(await readConfig(paths.sshConfig))
    .filter((block) => block.expiresAt.getTime() + EXPIRY_GRACE_MS <= now.getTime())
    .map((block) => block.alias);
  await expired.reduce((previous, alias) => previous.then(() => removeHost(paths, alias)), Promise.resolve());
  return expired;
}
