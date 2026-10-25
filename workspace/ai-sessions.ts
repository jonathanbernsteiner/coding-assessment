/**
 * Packs the AI tools' session files out of a running workspace as one tar.gz, best effort: what
 * exists is packed, what is missing is skipped, and a failure to pack never blocks the submit.
 * Paths were read in a booted sandbox (Oct 24, 2026): HOME is /vercel, the user ubuntu.
 */
import type { Sandbox } from "@vercel/sandbox";
import { logError } from "../lib/log.ts";
import { AI_SESSIONS_TARBALL_PATH, AI_SESSIONS_TIMEOUT_MS, repoDirOf } from "./config.ts";
import { errorMessage, runScript } from "./run-script.ts";
import { SANDBOX_HOME } from "./ssh/config.ts";

/** Relative to the home folder: where each CLI keeps its sessions. Only AI conversations, never the shell history. */
export const HOME_SESSION_PATHS = [
  ".claude/projects",
  ".claude/history.jsonl",
  ".codex/sessions",
  ".codex/history.jsonl",
  ".copilot/session-state",
] as const;
/** Relative to the repo folder: Aider writes its history next to the code. */
export const REPO_SESSION_PATHS = [".aider.chat.history.md", ".aider.input.history"] as const;

const NOTHING_MARKER = "nothing-to-pack";

/**
 * Lists what exists, packs it from the home folder (and the Aider files from the repo folder) and
 * prints the member count; prints the marker instead when no session file exists.
 */
export function packSessionsScript(repoDir: string, tarballPath: string = AI_SESSIONS_TARBALL_PATH): string {
  const homeTests = HOME_SESSION_PATHS.map((path) => `[ -e "${SANDBOX_HOME}/${path}" ] && home+=("${path}")`).join("\n");
  const repoTests = REPO_SESSION_PATHS.map((path) => `[ -e "${repoDir}/${path}" ] && repo+=("${path}")`).join("\n");
  return `
home=(); repo=()
${homeTests}
${repoTests}
if [ \${#home[@]} -eq 0 ] && [ \${#repo[@]} -eq 0 ]; then echo "${NOTHING_MARKER}"; exit 0; fi
args=()
[ \${#home[@]} -gt 0 ] && args+=(-C "${SANDBOX_HOME}" "\${home[@]}")
[ \${#repo[@]} -gt 0 ] && args+=(-C "${repoDir}" "\${repo[@]}")
# Exit 1 is "file changed as we read it": a tool still writing its session at submit; the archive is fine.
tar --ignore-failed-read -czf "${tarballPath}" "\${args[@]}" || [ $? -eq 1 ]
echo "packed \${#home[@]} home and \${#repo[@]} repo paths"
`;
}

/**
 * Packs and reads the session files; null when none exist. Throws when packing or reading fails (Live
 * capture says so; the submit goes on without them). Live activity packs to its own path, so a read
 * while the candidate submits never touches the submit's archive.
 */
export async function packAiSessions(sandbox: Sandbox, challengeId: string, tarballPath: string = AI_SESSIONS_TARBALL_PATH): Promise<Buffer | null> {
  const output = await runScript(sandbox, "Pack AI sessions", packSessionsScript(repoDirOf(challengeId), tarballPath));
  if (output.includes(NOTHING_MARKER)) return null;
  const archive = await sandbox.readFileToBuffer({ path: tarballPath });
  if (archive === null) throw new Error(`${tarballPath} is missing after packing`);
  return archive;
}

/** Resolves after `ms` with a timeout error, so a hung sandbox command cannot hold the submit. */
export function timeoutAfter(ms: number): { readonly promise: Promise<never>; readonly cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer after ${ms} ms`)), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/**
 * The packed session files, or null when there are none, packing failed or took longer than
 * AI_SESSIONS_TIMEOUT_MS (logged: the submit goes on without them, never blocked or failed by them).
 */
export async function readAiSessions(sandbox: Sandbox, challengeId: string, timeoutMs: number = AI_SESSIONS_TIMEOUT_MS): Promise<Buffer | null> {
  const timeout = timeoutAfter(timeoutMs);
  try {
    return await Promise.race([packAiSessions(sandbox, challengeId), timeout.promise]);
  } catch (error: unknown) {
    logError(`Pack AI sessions in sandbox ${sandbox.name} (${errorMessage(error)})`, error);
    return null;
  } finally {
    timeout.cancel();
  }
}
