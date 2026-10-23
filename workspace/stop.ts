import { errorMessage } from "./run-script.ts";
import { getSandbox } from "./sandbox.ts";

/** Stops a workspace sandbox. Safe to call on one that is already stopped. */
export async function stopWorkspace(sandboxId: string): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  await sandbox.stop().catch((error: unknown) => {
    throw new Error(`Could not stop sandbox ${sandboxId}: ${errorMessage(error)}`, { cause: error });
  });
}
