import { WorkspaceGoneError } from "./collect.ts";
import { errorMessage } from "./run-script.ts";
import { getSandbox } from "./sandbox.ts";
import { sessionStatus } from "./status.ts";

/** Extends a running workspace so it stops no earlier than `until`. Never resumes a stopped one. */
export async function keepWorkspaceAlive(sandboxId: string, until: Date): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  const status = sessionStatus(sandbox);
  if (status !== "running") throw new WorkspaceGoneError(`Sandbox ${sandboxId} is ${status}, it cannot be kept alive`);
  const { expiresAt } = sandbox;
  if (expiresAt === undefined) throw new Error(`Sandbox ${sandboxId} reports no timeout`);
  const extraMs = until.getTime() - expiresAt.getTime();
  if (extraMs <= 0) return;
  await sandbox.extendTimeout(extraMs).catch((error: unknown) => {
    throw new Error(`Could not extend sandbox ${sandboxId} by ${extraMs} ms: ${errorMessage(error)}`, { cause: error });
  });
}
