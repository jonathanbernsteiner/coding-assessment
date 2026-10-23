import { basename, dirname } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import { REPO_DIR, SUBMISSION_TARBALL_PATH, TARBALL_EXCLUDES } from "./config.ts";
import { readNotesFrom } from "./read-notes.ts";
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
}

/** The sandbox no longer runs (stopped or timed out): there is nothing left to collect. */
export class WorkspaceGoneError extends Error {
  name = "WorkspaceGoneError";
}

// A broken history must not block the rest of the submission, so git's error is kept as the log.
const GIT_LOG_SCRIPT = `git -C ${REPO_DIR} log --oneline 2>&1 || true`;

const TAR_SCRIPT = [
  "tar",
  ...TARBALL_EXCLUDES.map((name) => `--exclude=${name}`),
  `-czf ${SUBMISSION_TARBALL_PATH}`,
  `-C ${dirname(REPO_DIR)} ${basename(REPO_DIR)}`,
].join(" ");

async function readTarball(sandbox: Sandbox): Promise<Buffer> {
  await runScript(sandbox, "Pack repo", TAR_SCRIPT);
  const tarball = await sandbox.readFileToBuffer({ path: SUBMISSION_TARBALL_PATH }).catch((error: unknown) => {
    throw new Error(`Could not read the repo tarball: ${errorMessage(error)}`, { cause: error });
  });
  if (tarball === null) throw new Error(`Repo tarball ${SUBMISSION_TARBALL_PATH} is missing after packing`);
  return tarball;
}

/**
 * Reads NOTES.md, the git log and a tarball of the repo out of a running workspace.
 * Never resumes a stopped sandbox (that would boot an empty one): throws WorkspaceGoneError instead.
 */
export async function collectWork(sandboxId: string): Promise<CollectedWork> {
  const sandbox = await getSandbox(sandboxId);
  const status = sessionStatus(sandbox);
  if (status !== RUNNING_STATUS) {
    throw new WorkspaceGoneError(`Sandbox ${sandboxId} is ${status}, its files are gone`);
  }
  const [notes, gitLog, tarball] = await Promise.all([
    readNotesFrom(sandbox),
    runScript(sandbox, "Read git log", GIT_LOG_SCRIPT),
    readTarball(sandbox),
  ]);
  return { notes, gitLog, tarball };
}
