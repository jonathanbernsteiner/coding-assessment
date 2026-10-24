import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Challenge } from "../lib/challenges/schema.ts";
import { DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import type { Workspace } from "../workspace/create.ts";
import { notesPathOf, repoDirOf } from "../workspace/config.ts";
import { runScript } from "../workspace/run-script.ts";
import { getSandbox } from "../workspace/sandbox.ts";
import type { WorkspaceGateway } from "../lib/workspace-gateway.ts";

const run = promisify(execFile);

export function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Check failed: ${message}`);
  console.log(`  ok  ${message}`);
}

/** Wraps a gateway and remembers every sandbox it created, so the script can stop them all. */
export function trackingGateway(inner: WorkspaceGateway): { gateway: WorkspaceGateway; created: () => readonly string[] } {
  let created: readonly string[] = [];
  const gateway: WorkspaceGateway = {
    ...inner,
    async create(challenge: Challenge): Promise<Workspace> {
      const workspace = await inner.create(challenge);
      created = [...created, workspace.sandboxId];
      return workspace;
    },
  };
  return { gateway, created: () => created };
}

/** What a candidate would do in the terminal: write NOTES.md and commit it (the default challenge's repo). */
export async function writeAndCommitNotes(sandboxId: string, notes: string, message: string): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  const script = `
cd ${repoDirOf(DEFAULT_CHALLENGE_ID)}
printf '%s' "$NOTES_CONTENT" > ${notesPathOf(DEFAULT_CHALLENGE_ID)}
git add NOTES.md
git commit -q -m "${message}"
`;
  await runScript(sandbox, "Write and commit NOTES.md", script, { env: { NOTES_CONTENT: notes } });
}

/** Lists the entries of a .tar.gz with the local tar. */
export async function tarEntries(tarball: Buffer): Promise<readonly string[]> {
  const folder = await mkdtemp(join(tmpdir(), "assessment-e2e-tar-"));
  try {
    const path = join(folder, "repo.tar.gz");
    await writeFile(path, tarball);
    const { stdout } = await run("tar", ["-tzf", path]);
    return stdout.split("\n").filter((line) => line !== "");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
