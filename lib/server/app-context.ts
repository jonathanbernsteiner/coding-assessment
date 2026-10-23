import { type AppConfig, loadConfig } from "../config.ts";
import type { Invite } from "../invite/schema.ts";
import { inviteTokenSchema } from "../invite/schema.ts";
import type { Deps } from "../services/deps.ts";
import { syncInvite } from "../services/sync.ts";
import { createLocalStores } from "../storage/stores.ts";
import { createSandboxGateway } from "../workspace-gateway.ts";

export interface AppContext {
  readonly config: AppConfig;
  readonly deps: Deps;
}

/** Wires config, storage and the sandbox gateway for one request. Cheap: nothing here opens a connection. */
export function appContext(): AppContext {
  const config = loadConfig();
  const deps: Deps = {
    ...createLocalStores(config.dataDir),
    workspaces: createSandboxGateway({ snapshotId: config.snapshotId }),
    now: () => new Date(),
    timeLimitMs: config.timeLimitMs,
  };
  return { config, deps };
}

/**
 * Loads the invite behind a candidate link and runs the per-request sync
 * (auto-submit once time is up). Null for a malformed or unknown token.
 */
export async function loadInviteForPage(deps: Deps, rawToken: string): Promise<Invite | null> {
  const parsed = inviteTokenSchema.safeParse(rawToken);
  return parsed.success ? syncInvite(deps, parsed.data) : null;
}
