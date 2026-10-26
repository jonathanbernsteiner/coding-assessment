import { errorMessage } from "../workspace/run-script.ts";

export { errorMessage };

/** Server side error log with the step it happened in. Never shown to candidates. */
export function logError(context: string, error: unknown): void {
  console.error(`[assessment] ${context}: ${errorMessage(error)}`, error);
}

/** A line for the server log about a change the team made (who changed what). Never shown to candidates. */
export function logInfo(line: string): void {
  console.info(`[assessment] ${line}`);
}

/**
 * A warning: something is off that the page already says in words (a stored blob that is no
 * archive, a Slack webhook Slack refuses). Kept out of the error log so real failures stay visible.
 */
export function logWarning(context: string, error: unknown): void {
  console.warn(error === null ? `[assessment] ${context}` : `[assessment] ${context}: ${errorMessage(error)}`);
}
