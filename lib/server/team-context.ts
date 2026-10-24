import { loadConfig } from "../config.ts";
import type { TeamDeps } from "../team/deps.ts";
import { DEFAULT_SCRYPT_PARAMS } from "../team/password.ts";
import { createTeamStore } from "../team/storage/stores.ts";

/** Wires the team store for one request. Cheap: nothing connects yet. */
export function teamDeps(): TeamDeps {
  const config = loadConfig();
  return {
    store: createTeamStore(config.storage),
    now: () => new Date(),
    breakGlassPassword: config.reviewerPassword,
    passwordParams: DEFAULT_SCRYPT_PARAMS,
  };
}
