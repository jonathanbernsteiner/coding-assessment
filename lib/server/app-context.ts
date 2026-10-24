import { timeLimitsWith } from "../challenges/clocks.ts";
import { createStarterSource } from "../challenges/starter-source.ts";
import { type AppConfig, loadConfig } from "../config.ts";
import type { Invite } from "../invite/schema.ts";
import { inviteTokenSchema } from "../invite/schema.ts";
import type { Deps } from "../services/deps.ts";
import { syncInvite } from "../services/sync.ts";
import { createStores } from "../storage/stores.ts";
import { createSandboxGateway } from "../workspace-gateway.ts";
import { notifyTeamAfterResponse } from "./notification-trigger.ts";

export interface AppContext {
  readonly config: AppConfig;
  readonly deps: Deps;
}

/** Wires config, storage and the sandbox gateway for one request. Cheap: nothing here opens a connection. */
export function appContext(): AppContext {
  const config = loadConfig();
  const stores = createStores(config.storage);
  const deps: Deps = {
    ...stores,
    workspaces: createSandboxGateway({ snapshotIds: config.snapshotIds, starter: createStarterSource(stores.artifacts) }),
    now: () => new Date(),
    timeLimitMsOf: timeLimitsWith(config.clocks),
    notify: notifyTeamAfterResponse,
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
