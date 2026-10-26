import { basename, dirname } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import { logWarning } from "../lib/log.ts";
import { COMMIT_LOG_FORMAT } from "../lib/review/commit-log.ts";
import { MAX_LOG_BYTES, MAX_LOG_COMMITS, MAX_REPO_TAR_BYTES, MAX_UNPACKED_ARCHIVE_BYTES, REPO_FILE_LIMITS, SKIPPED_NOTE_NAME } from "../lib/submission/limits.ts";
import { readAiSessions } from "./ai-sessions.ts";
import { repoDirOf, SUBMISSION_TARBALL_PATH, TARBALL_EXCLUDES } from "./config.ts";
import { cappedPackScript, packedSummary } from "./pack-capped.ts";
import { readWholeFileCapped } from "./read-capped.ts";
import { readNotesFrom } from "./read-notes.ts";
import { readCaptureText } from "./shell-capture.ts";
import { errorMessage, runScript } from "./run-script.ts";
import { getSandbox } from "./sandbox.ts";
import { sessionStatus } from "./status.ts";

const RUNNING_STATUS = "running";

/** What a submission takes out of the workspace. */
export interface CollectedWork {
  /** NOTES.md at the repo root, or null when the candidate did not write one. */
  readonly notes: string | null;
  /** `git log --oneline`, or git's error output when the history is broken. */
  readonly gitLog: string;
  /** gzip tar of the repo folder (working tree and .git, without rebuildable folders). */
  readonly tarball: Buffer;
  /** Each commit with its date and changed lines (lib/review/commit-log.ts); empty when git has no history.. */
  readonly commitLog?: string;
  /** gzip tar of the AI tools' session files (workspace/ai-sessions.ts); null when there are none. */
  readonly aiSessions: Buffer | null;
  /** Live activity's text at the submit (lib/capture/script.ts): file edits and terminal commands; left out when it could not be read.. */
  readonly activity?: string;
}

/** The sandbox no longer runs (stopped or timed out): there is nothing left to collect. */
export class WorkspaceGoneError extends Error {
  name = "WorkspaceGoneError";
}

/** The newest commits and bytes only: a candidate can make a million commits or a megabyte subject. */
const LOG_CAP = `-n ${MAX_LOG_COMMITS}`;
const BYTES_CAP = `| head -c ${MAX_LOG_BYTES}`;
// A broken history must not block the rest of the submission, so git's error is kept as the log.
export const gitLogScript = (repoDir: string) => `git -C ${repoDir} log ${LOG_CAP} --oneline 2>&1 ${BYTES_CAP} || true`;
/** The review's Session timeline: per commit its hash, own date and subject, then its --numstat lines. */
export const commitLogScript = (repoDir: string) => `git -C ${repoDir} log ${LOG_CAP} --format='${COMMIT_LOG_FORMAT}' --numstat 2>/dev/null ${BYTES_CAP} || true`;

/** The repo folder (working tree and .git, without rebuildable folders) as a tar.gz of at most MAX_REPO_TAR_BYTES unpacked. */
export const repoPackScript = (repoDir: string) =>
  cappedPackScript({
    sources: [{ dir: dirname(repoDir), paths: [basename(repoDir)] }],
    out: SUBMISSION_TARBALL_PATH,
    prune: TARBALL_EXCLUDES,
    fileLimits: REPO_FILE_LIMITS,
    maxTarBytes: MAX_REPO_TAR_BYTES,
    notePath: `${basename(repoDir)}/${SKIPPED_NOTE_NAME}`,
  });

async function readTarball(sandbox: Sandbox, repoDir: string): Promise<Buffer> {
  const summary = packedSummary(await runScript(sandbox, "Pack repo", repoPackScript(repoDir)));
  if (summary !== null && (summary.skipped > 0 || summary.fileLimit === null)) {
    logWarning(`Pack repo in sandbox ${sandbox.name}`, summary.fileLimit === null ? "too big, only the note was packed" : `${summary.skipped} files over ${summary.fileLimit} bytes left out`);
  }
  const tarball = await readWholeFileCapped(sandbox, SUBMISSION_TARBALL_PATH, MAX_UNPACKED_ARCHIVE_BYTES).catch((error: unknown) => {
    throw new Error(`Could not read the repo tarball: ${errorMessage(error)}`, { cause: error });
  });
  if (tarball === null) throw new Error(`Repo tarball ${SUBMISSION_TARBALL_PATH} is missing after packing`);
  return tarball;
}

/** The sandbox API's answer for an id it no longer knows (stopped and gone, or never ours). */
const NOT_FOUND = /not found|404|does not exist|no such sandbox/i;
export const isSandboxNotFound = (error: unknown): boolean => NOT_FOUND.test(errorMessage(error));

/** The running sandbox; WorkspaceGoneError when it is gone or stopped. Never resumes a stopped one (that would boot an empty one). */
export async function runningSandbox(sandboxId: string): Promise<Sandbox> {
  const sandbox = await getSandbox(sandboxId).catch((error: unknown) => {
    if (isSandboxNotFound(error)) throw new WorkspaceGoneError(`Sandbox ${sandboxId} is gone: ${errorMessage(error)}`, { cause: error });
    throw error;
  });
  const status = sessionStatus(sandbox);
  if (status !== RUNNING_STATUS) {
    throw new WorkspaceGoneError(`Sandbox ${sandboxId} is ${status}, its files are gone`);
  }
  return sandbox;
}

/**
 * Reads NOTES.md, the git log, a tarball of the challenge's repo and the AI tools' session files out of a running workspace.
 * Never resumes a stopped sandbox (that would boot an empty one): throws WorkspaceGoneError instead.
 */
export async function collectWork(sandboxId: string, challenge: Pick<Challenge, "id">): Promise<CollectedWork> {
  const sandbox = await runningSandbox(sandboxId);
  const repoDir = repoDirOf(challenge.id);
  const [notes, gitLog, tarball, aiSessions, commitLog, activity] = await Promise.all([
    readNotesFrom(sandbox, challenge.id),
    runScript(sandbox, "Read git log", gitLogScript(repoDir)),
    readTarball(sandbox, repoDir),
    readAiSessions(sandbox, challenge.id),
    // Only the timeline reads it: it never holds up a submit.
    runScript(sandbox, "Read commit log", commitLogScript(repoDir)).catch(() => ""),
    // Live activity's stored view; like the commit log, it never holds up a submit.
    readCaptureText(sandbox, challenge.id).catch(() => undefined),
  ]);
  return { notes, gitLog, tarball, aiSessions, commitLog, ...(activity === undefined ? {} : { activity }) };
}
