/**
 * Builds the coding-assessment client (cli/) and packs it as public/coding-assessment.tgz, which the app
 * serves so candidates can run `npx -y <app>/coding-assessment.tgz connect …` before it is on npm. The
 * same build is packed once more as public/coding-challenge.tgz under the client's old name and bin, so a workspace page opened before the rename still installs what it shows.
 * Runs before `next build`, also on Vercel.
 *
 *   pnpm build:client
 */
import { execFile } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { CLIENT_PACKAGE, LEGACY_CLIENT_PACKAGE } from "../lib/editor-commands.ts";
import { errorMessage } from "../lib/log.ts";

const run = promisify(execFile);
const ROOT = process.cwd();
const CLI_DIR = join(ROOT, "cli");
const DIST_DIR = join(CLI_DIR, "dist");
const PUBLIC_DIR = join(ROOT, "public");
const EXECUTABLE_MODE = 0o755;
const MAIN_FILE = "dist/main.js";

const manifestSchema = z.looseObject({ name: z.string(), bin: z.record(z.string(), z.string()) });
const packSchema = z.array(z.object({ filename: z.string() })).min(1);

/** npm pack of a package folder into public/<name>.tgz. */
async function pack(dir: string, name: string): Promise<string> {
  const { stdout } = await run("npm", ["pack", dir, "--pack-destination", PUBLIC_DIR, "--json", "--silent"]);
  const [packed] = packSchema.parse(JSON.parse(stdout));
  const tarball = join(PUBLIC_DIR, `${name}.tgz`);
  await rename(join(PUBLIC_DIR, packed?.filename ?? ""), tarball);
  return tarball;
}

/** The built client under its old name: a copy of cli/ with the manifest's name and bin renamed. */
async function packLegacy(): Promise<string> {
  const manifest = manifestSchema.parse(JSON.parse(await readFile(join(CLI_DIR, "package.json"), "utf8")));
  const dir = await mkdtemp(join(tmpdir(), "assess-client-"));
  try {
    await cp(DIST_DIR, join(dir, "dist"), { recursive: true });
    await writeFile(join(dir, "package.json"), JSON.stringify({ ...manifest, name: LEGACY_CLIENT_PACKAGE, bin: { [LEGACY_CLIENT_PACKAGE]: MAIN_FILE } }, null, 2));
    return await pack(dir, LEGACY_CLIENT_PACKAGE);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  await rm(DIST_DIR, { recursive: true, force: true });
  await run(join(ROOT, "node_modules", ".bin", "tsc"), ["-p", join(CLI_DIR, "tsconfig.json")]);
  await chmod(join(DIST_DIR, "main.js"), EXECUTABLE_MODE);
  await mkdir(PUBLIC_DIR, { recursive: true });
  const current = await pack(CLI_DIR, CLIENT_PACKAGE);
  const legacy = await packLegacy();
  process.stdout.write(`Packed ${current} and ${legacy}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Could not build the client.\n${errorMessage(error)}\n`);
  process.exitCode = 1;
});
