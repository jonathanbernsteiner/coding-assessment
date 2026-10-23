import type { Sandbox } from "@vercel/sandbox";
import { getSandbox } from "./sandbox.ts";

/** What a sandbox reports when it has no session at all. */
export const NO_SESSION_STATUS = "no-session";

/**
 * The status of the sandbox's current session ("running", "stopped", ...).
 * The SDK throws when there is no session; that is reported as NO_SESSION_STATUS, not as an error.
 */
export function sessionStatus(sandbox: Sandbox): string {
  try {
    return sandbox.status;
  } catch {
    return NO_SESSION_STATUS;
  }
}

/** Looks the sandbox up without resuming it and returns its session status. */
export async function workspaceStatus(sandboxId: string): Promise<string> {
  return sessionStatus(await getSandbox(sandboxId));
}
