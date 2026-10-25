/**
 * The workspace end of Live activity's text (lib/capture/script.ts): the terminals' live history set up
 * at boot, and the capture script run on demand and at the submit.
 */
import type { Sandbox } from "@vercel/sandbox";
import { captureScript, liveHistoryScript, type ShellPaths } from "../lib/capture/script.ts";
import { logError } from "../lib/log.ts";
import { repoDirOf } from "./config.ts";
import { runScript } from "./run-script.ts";
import { SANDBOX_HOME } from "./ssh/config.ts";

/** The workspace user's ~/.bashrc and the history file the terminals append to. */
export const SHELL_PATHS: ShellPaths = { bashrc: `${SANDBOX_HOME}/.bashrc`, historyFile: `${SANDBOX_HOME}/.bash_history` };

/**
 * Makes every terminal write each command to the history as it runs. Best effort: a workspace without
 * it still works, and Live activity then says it received no command stream.
 */
export async function enableLiveHistory(sandbox: Sandbox): Promise<void> {
  try {
    await runScript(sandbox, "Keep the shell history live", liveHistoryScript(SHELL_PATHS));
  } catch (error: unknown) {
    logError(`Keep the shell history live in sandbox ${sandbox.name}`, error);
  }
}

/** The commits, the files changed against the starter and the terminal history, as one marked text. */
export function readCaptureText(sandbox: Sandbox, challengeId: string): Promise<string> {
  return runScript(sandbox, "Read live capture", captureScript(repoDirOf(challengeId), SHELL_PATHS));
}
