import { errorMessage } from "../workspace/run-script.ts";

export { errorMessage };

/** Server side error log with the step it happened in. Never shown to candidates. */
export function logError(context: string, error: unknown): void {
  console.error(`[assessment] ${context}: ${errorMessage(error)}`, error);
}
