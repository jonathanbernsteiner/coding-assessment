import { Readable } from "node:stream";
import type { Sandbox } from "@vercel/sandbox";
import { describe, expect, it } from "vitest";
import { HOME_SESSION_PATHS, packSessionsScript, readAiSessions, REPO_SESSION_PATHS } from "../workspace/ai-sessions.ts";

const NEVER_ANSWERS = 5;

/** A sandbox whose commands never finish, as a hung workspace would. */
const hungSandbox = { name: "sbx-hung", runCommand: () => new Promise(() => {}) } as unknown as Sandbox;
/** A sandbox whose command fails outright. */
const brokenSandbox = { name: "sbx-broken", runCommand: () => Promise.reject(new Error("sandbox gone")) } as unknown as Sandbox;
const ARCHIVE = Buffer.from("packed sessions");

/** A sandbox whose pack script prints `stdout` and whose archive file holds ARCHIVE. */
function answeringSandbox(stdout: string): { readonly sandbox: Sandbox; readonly reads: string[] } {
  const reads: string[] = [];
  const sandbox = {
    name: "sbx-ok",
    runCommand: async () => ({ exitCode: 0, stdout: async () => stdout, stderr: async () => "" }),
    readFile: async ({ path }: { readonly path: string }) => {
      reads.push(path);
      return Readable.from([ARCHIVE]);
    },
  } as unknown as Sandbox;
  return { sandbox, reads };
}

describe("packing the AI tools' session files", () => {
  it("packs the four tools' session paths and never the shell history", () => {
    const script = packSessionsScript("/vercel/sandbox/repo");
    [...HOME_SESSION_PATHS, ...REPO_SESSION_PATHS].forEach((path) => expect(script).toContain(path));
    expect(script).not.toContain("bash_history");
    expect(HOME_SESSION_PATHS).toEqual([".claude/projects", ".claude/history.jsonl", ".codex/sessions", ".codex/history.jsonl", ".copilot/session-state"]);
  });

  it("accepts tar's exit 1, a session file still being written at submit", () => {
    expect(packSessionsScript("/vercel/sandbox/repo")).toMatch(/tar --ignore-failed-read .* \|\| \[ \$\? -eq 1 \]/);
  });

  it("gives up after the timeout instead of holding the submit", async () => {
    await expect(readAiSessions(hungSandbox, "library-loans", NEVER_ANSWERS)).resolves.toBeNull();
  });

  it("reads the packed archive back, and nothing when there was nothing to pack", async () => {
    const packed = answeringSandbox("packed 2 home and 1 repo paths\n");
    await expect(readAiSessions(packed.sandbox, "library-loans")).resolves.toEqual(ARCHIVE);
    expect(packed.reads).toEqual(["/tmp/ai-sessions.tar.gz"]);
    const empty = answeringSandbox("nothing-to-pack\n");
    await expect(readAiSessions(empty.sandbox, "library-loans")).resolves.toBeNull();
    expect(empty.reads).toEqual([]);
  });

  it("answers null when the sandbox command fails", async () => {
    await expect(readAiSessions(brokenSandbox, "library-loans")).resolves.toBeNull();
  });
});
