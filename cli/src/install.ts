import { spawn } from "node:child_process";
import { copyFile, mkdir, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type ClientPaths, runningClientDir } from "./paths.ts";

const PRIVATE_DIR_MODE = 0o700;
const CLIENT_FILE = /\.(js|ts)$/;
const TYPE_DECLARATION = /\.d\.ts$/;
/** main.js when installed from the package, main.ts when run from the repo. */
const MAIN_FILE = `main${extname(fileURLToPath(import.meta.url))}`;

/**
 * Copies the client next to the keys, so the SSH config's ProxyCommand keeps working when the
 * npx cache is cleaned. The client has no dependencies, so its own files are all it needs.
 */
export async function installClient(paths: ClientPaths): Promise<string> {
  const source = runningClientDir();
  const target = join(paths.clientDir, MAIN_FILE);
  if (resolve(source) === resolve(paths.clientDir)) return target;
  const files = (await readdir(source)).filter((name) => CLIENT_FILE.test(name) && !TYPE_DECLARATION.test(name));
  await mkdir(paths.clientDir, { recursive: true, mode: PRIVATE_DIR_MODE });
  await Promise.all(files.map((name) => copyFile(join(source, name), join(paths.clientDir, name))));
  return target;
}

/**
 * Starts the one background process this client leaves behind: it only sleeps until the time is up,
 * removes the alias's block and keys, and exits. It watches and records nothing.
 */
export function scheduleRemoval(mainPath: string, alias: string, pathArgs: readonly string[]): void {
  const child = spawn(process.execPath, [mainPath, "expire", alias, ...pathArgs], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}
