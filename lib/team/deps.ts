import type { ScryptParams } from "./password.ts";
import type { TeamStore } from "./store.ts";

export interface TeamDeps {
  readonly store: TeamStore;
  readonly now: () => Date;
  /** REVIEWER_PASSWORD: the break-glass owner login while no owner has a password (lib/team/break-glass.ts). */
  readonly breakGlassPassword: string | undefined;
  /** The cost of new password hashes; checks read the cost stored with each hash. */
  readonly passwordParams: ScryptParams;
  /** SETTINGS_ENCRYPTION_KEY, which seals two-factor keys; without it two-factor cannot be turned on. */
  readonly secretKey?: Buffer;
}
