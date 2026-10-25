import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Challenge } from "../lib/challenges/schema.ts";
import { DEFAULT_CHALLENGE_ID } from "../lib/challenges/registry.ts";
import type { Workspace } from "../workspace/create.ts";
import { notesPathOf, repoDirOf } from "../workspace/config.ts";
import { SANDBOX_HOME } from "../workspace/ssh/config.ts";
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

/** What Claude Code writes for one typed prompt and its reply, in the session file it keeps under ~/.claude/projects. */
export const FAKE_CLAUDE_SESSION_ID = "e2e00000-0000-4000-8000-000000000001";
export const FAKE_CLAUDE_PROMPT = "E2E: what is the biggest problem in this codebase?";
export const FAKE_CLAUDE_REPLY = "E2E: two search indexes compute the same quantity.";

function fakeClaudeSession(): string {
  const base = { isSidechain: false, sessionId: FAKE_CLAUDE_SESSION_ID, cwd: repoDirOf(DEFAULT_CHALLENGE_ID), version: "2.1.308" };
  const lines = [
    { ...base, type: "user", uuid: "u1", parentUuid: null, timestamp: "2026-10-24T20:25:14.064Z", message: { role: "user", content: FAKE_CLAUDE_PROMPT } },
    { ...base, type: "assistant", uuid: "a1", parentUuid: "u1", timestamp: "2026-10-24T20:25:20.000Z", message: { id: "msg_e2e", role: "assistant", content: [{ type: "text", text: FAKE_CLAUDE_REPLY }] } },
  ];
  return `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`;
}

/** Writes a Claude Code session file where the CLI would, as if the candidate had used it in the workspace. */
export async function writeFakeClaudeSession(sandboxId: string): Promise<string> {
  const sandbox = await getSandbox(sandboxId);
  const folder = `${SANDBOX_HOME}/.claude/projects/${repoDirOf(DEFAULT_CHALLENGE_ID).replaceAll("/", "-")}`;
  const path = `${folder}/${FAKE_CLAUDE_SESSION_ID}.jsonl`;
  await runScript(sandbox, "Write a Claude Code session file", `mkdir -p "${folder}"\nprintf '%s' "$SESSION_CONTENT" > "${path}"`, { env: { SESSION_CONTENT: fakeClaudeSession() } });
  return path;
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
