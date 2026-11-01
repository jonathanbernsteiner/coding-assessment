/** The repo is marked as trusted for Claude Code and Copilot when the workspace is prepared: the first `claude` asks no trust question. */
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import { describe, expect, it } from "vitest";
import { TRUST_REPO_JS, trustRepoInAiClis } from "../workspace/ai-trust.ts";

const REPO = "/vercel/sandbox/library-loans";
const FILE_MODE_BITS = 0o777;

/** Runs the script as the sandbox does, against a home folder of the test's own. */
const runIn = (home: string) => execFileSync(process.execPath, ["-e", TRUST_REPO_JS], { env: { ...process.env, HOME_DIR: home, REPO_DIR: REPO } });
const readJson = async (path: string) => JSON.parse((await readFile(path, "utf8")).replace(/^\s*\/\/.*$/gm, "")) as Record<string, unknown>;

async function withHome(run: (home: string) => Promise<void>): Promise<void> {
  const home = await mkdtemp(join(tmpdir(), "ai-trust-"));
  try {
    await run(home);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

describe("trusting the repo in the AI CLIs", () => {
  it("writes Claude Code's and Copilot's trust for the repo into an empty home, readable by the user only", () =>
    withHome(async (home) => {
      runIn(home);
      expect(await readJson(join(home, ".claude.json"))).toEqual({ projects: { [REPO]: { hasTrustDialogAccepted: true } } });
      expect(await readJson(join(home, ".copilot", "config.json"))).toEqual({ trustedFolders: [REPO] });
      expect((await stat(join(home, ".claude.json"))).mode & FILE_MODE_BITS).toBe(0o600);
    }));

  it("keeps what the files already hold, Copilot's comment header included, and adds the repo once", () =>
    withHome(async (home) => {
      await writeFile(join(home, ".claude.json"), JSON.stringify({ theme: "dark", projects: { "/other": { hasTrustDialogAccepted: false }, [REPO]: { allowedTools: ["Bash"] } } }));
      await mkdir(join(home, ".copilot"));
      await writeFile(join(home, ".copilot", "config.json"), `// User settings belong in settings.json.\n// This file is managed automatically.\n${JSON.stringify({ firstLaunchAt: "2026-11-01T00:00:00.000Z", trustedFolders: [REPO] })}`);
      runIn(home);
      runIn(home);
      expect(await readJson(join(home, ".claude.json"))).toEqual({
        theme: "dark",
        projects: { "/other": { hasTrustDialogAccepted: false }, [REPO]: { allowedTools: ["Bash"], hasTrustDialogAccepted: true } },
      });
      expect(await readJson(join(home, ".copilot", "config.json"))).toEqual({ firstLaunchAt: "2026-11-01T00:00:00.000Z", trustedFolders: [REPO] });
    }));

  it("runs the script in the sandbox for the workspace user's home and the challenge's repo, with no key or login", async () => {
    const calls: { readonly args: readonly string[]; readonly env: Readonly<Record<string, string>> }[] = [];
    const sandbox = {
      name: "sbx",
      runCommand: async (command: { readonly args: readonly string[]; readonly env: Readonly<Record<string, string>> }) => {
        calls.push(command);
        return { exitCode: 0, stdout: async () => "", stderr: async () => "" };
      },
    } as unknown as Sandbox;
    await trustRepoInAiClis(sandbox, "library-loans");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args.at(-1)).toBe('node -e "$TRUST_REPO_JS"');
    expect(calls[0]?.env).toEqual({ TRUST_REPO_JS, HOME_DIR: "/vercel", REPO_DIR: REPO });
    expect(TRUST_REPO_JS).not.toMatch(/api[_-]?key|token|login|auth/i);
  });
});
