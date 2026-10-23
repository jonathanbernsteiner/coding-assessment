import { hasStatus } from "../lib/invite/schema.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { workspaceStatus } from "../workspace/status.ts";
import { stopWorkspace } from "../workspace/stop.ts";

const STOPPED = "stopped";

export function e2eStores() {
  const dataDir = process.env.E2E_DATA_DIR;
  if (dataDir === undefined) throw new Error("E2E_DATA_DIR is not set; run through playwright.config.ts");
  return createLocalStores(dataDir);
}

/** The sandbox the invite holds while its workspace runs. */
export async function runningSandboxId(token: string): Promise<string | null> {
  const invite = await e2eStores().invites.findByToken(token);
  if (invite === null || !hasStatus(invite, "active", "submitting")) return null;
  return invite.state.workspace?.sandboxId ?? null;
}

/** Cleanup that runs whatever happened: every sandbox seen in the test ends stopped. Returns the final statuses. */
export async function stopSandboxes(sandboxIds: readonly string[]): Promise<readonly string[]> {
  return Promise.all(
    sandboxIds.map(async (sandboxId) => {
      if ((await workspaceStatus(sandboxId)) !== STOPPED) await stopWorkspace(sandboxId);
      return workspaceStatus(sandboxId);
    }),
  );
}
