import { execFile } from "node:child_process";
import { chmod, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { errorMessage } from "../lib/log.ts";

const run = promisify(execFile);
const ROOT = process.cwd();
const CLI_DIR = join(ROOT, "cli");
const DIST_DIR = join(CLI_DIR, "dist");
const PUBLIC_DIR = join(ROOT, "public");
const TARBALL = join(PUBLIC_DIR, "coding-challenge.tgz");
const EXECUTABLE_MODE = 0o755;

async function main(): Promise<void> {
  await rm(DIST_DIR, { recursive: true, force: true });
  await run(join(ROOT, "node_modules", ".bin", "tsc"), ["-p", join(CLI_DIR, "tsconfig.json")]);
  await chmod(join(DIST_DIR, "main.js"), EXECUTABLE_MODE);
  await mkdir(PUBLIC_DIR, { recursive: true });
  const { stdout } = await run("npm", ["pack", CLI_DIR, "--pack-destination", PUBLIC_DIR, "--json", "--silent"]);
  const [packed] = JSON.parse(stdout) as readonly { readonly filename: string }[];
  if (packed === undefined) throw new Error("npm pack reported no file");
  await rename(join(PUBLIC_DIR, packed.filename), TARBALL);
  process.stdout.write(`Packed ${TARBALL}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Could not build the client.\n${errorMessage(error)}\n`);
  process.exitCode = 1;
});
