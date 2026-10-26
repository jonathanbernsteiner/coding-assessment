/**
 * Packs the AI tools' session files out of a running workspace as one tar.gz, best effort: what
 * exists is packed, what is missing is skipped, and a failure to pack never blocks the submit.
 * Paths were read in a booted sandbox: HOME is /vercel, the user ubuntu.
 */
import type { Sandbox } from "@vercel/sandbox";
import { logError } from "../lib/log.ts";
import { AI_LOG_LIMITS, MAX_AI_SESSIONS_TAR_BYTES, MAX_UNPACKED_ARCHIVE_BYTES, SKIPPED_NOTE_NAME } from "../lib/submission/limits.ts";
import { AI_SESSIONS_TARBALL_PATH, AI_SESSIONS_TIMEOUT_MS, repoDirOf } from "./config.ts";
import { cappedPackScript, shellQuote } from "./pack-capped.ts";
import { readWholeFileCapped } from "./read-capped.ts";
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
 * Prints the marker when no session file exists; else packs what exists from the home folder (and
 * the Aider files from the repo folder), leaving out a log over MAX_AI_LOG_BYTES and naming it in the
 * archive's note (lib/ai-prompts/record.ts lists it as unreadable). A file a tool still writes at the
 * submit makes tar exit 1; the archive is fine (--ignore-failed-read, `|| [ $? -eq 1 ]`).
 */
export function packSessionsScript(repoDir: string, tarballPath: string = AI_SESSIONS_TARBALL_PATH): string {
  const candidates = [...HOME_SESSION_PATHS.map((path) => `${SANDBOX_HOME}/${path}`), ...REPO_SESSION_PATHS.map((path) => `${repoDir}/${path}`)];
  return `
found=''
for path in ${candidates.map(shellQuote).join(" ")}; do
  if [ -e "$path" ]; then found=1; fi
done
if [ -z "$found" ]; then echo "${NOTHING_MARKER}"; exit 0; fi
${cappedPackScript({
  sources: [
    { dir: SANDBOX_HOME, paths: HOME_SESSION_PATHS },
    { dir: repoDir, paths: REPO_SESSION_PATHS },
  ],
  out: tarballPath,
  fileLimits: AI_LOG_LIMITS,
  maxTarBytes: MAX_AI_SESSIONS_TAR_BYTES,
  notePath: SKIPPED_NOTE_NAME,
  tarFlags: ["--ignore-failed-read"],
})}`;
}

/**
 * Packs and reads the session files; null when none exist. Throws when packing or reading fails (Live
 * capture says so; the submit goes on without them). Live activity packs to its own path, so a read
 * while the candidate submits never touches the submit's archive.
 */
export async function packAiSessions(sandbox: Sandbox, challengeId: string, tarballPath: string = AI_SESSIONS_TARBALL_PATH): Promise<Buffer | null> {
  const output = await runScript(sandbox, "Pack AI sessions", packSessionsScript(repoDirOf(challengeId), tarballPath));
  if (output.includes(NOTHING_MARKER)) return null;
  const archive = await readWholeFileCapped(sandbox, tarballPath, MAX_UNPACKED_ARCHIVE_BYTES);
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
