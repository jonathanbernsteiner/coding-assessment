/**
 * Live activity's read of a running workspace (lib/capture/load.ts asks, at most every few seconds per
 * candidate): the capture text and the AI tools' session files, in parallel, within a time limit.
 * Never resumes a stopped sandbox.
 */
import { errorMessage } from "../lib/log.ts";
import { packAiSessions, timeoutAfter } from "./ai-sessions.ts";
import { runningSandbox } from "./collect.ts";
import { readCaptureText } from "./shell-capture.ts";

/** Longest a live read may take; the panel tries again on its next refresh. */
export const LIVE_CAPTURE_TIMEOUT_MS = 20_000;
/** Live activity's own archive path: a read during a submit never touches the submit's archive. */
const LIVE_SESSIONS_PATH = "/tmp/ai-sessions-live.tar.gz";

export interface WorkspaceCapture {
  /** The capture script's output (lib/capture/script.ts). */
  readonly text: string;
  /** The AI tools' session files as a tar.gz; null when none exist yet. */
  readonly aiSessions: Buffer | null;
  /** Why the session files could not be read; null when they were. */
  readonly aiSessionsError: string | null;
}

async function readBoth(sandboxId: string, challengeId: string): Promise<WorkspaceCapture> {
  const sandbox = await runningSandbox(sandboxId);
  const [text, sessions] = await Promise.all([
    readCaptureText(sandbox, challengeId),
    packAiSessions(sandbox, challengeId, LIVE_SESSIONS_PATH).then(
      (archive) => ({ archive, error: null }),
      (error: unknown) => ({ archive: null, error: errorMessage(error) }),
    ),
  ]);
  return { text, aiSessions: sessions.archive, aiSessionsError: sessions.error };
}

/** Throws WorkspaceGoneError when the sandbox no longer runs, and an error after the time limit. */
export async function captureWorkspace(sandboxId: string, challengeId: string, timeoutMs: number = LIVE_CAPTURE_TIMEOUT_MS): Promise<WorkspaceCapture> {
  const timeout = timeoutAfter(timeoutMs);
  try {
    return await Promise.race([readBoth(sandboxId, challengeId), timeout.promise]);
  } finally {
    timeout.cancel();
  }
}
