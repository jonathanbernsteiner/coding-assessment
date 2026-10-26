import type { ScryptParams } from "./password.ts";
import type { TeamStore } from "./store.ts";
import type { TwoFactorRule } from "./two-factor-rule.ts";
import type { SecurityNotifier } from "./security-notice.ts";

export interface TeamDeps {
  readonly store: TeamStore;
  readonly now: () => Date;
  /** REVIEWER_PASSWORD: the break-glass owner login while no owner has a password (lib/team/break-glass.ts). */
  readonly breakGlassPassword: string | undefined;
  /** The cost of new password hashes; checks read the cost stored with each hash. */
  readonly passwordParams: ScryptParams;
  /** SETTINGS_ENCRYPTION_KEY, which seals two-factor keys; without it two-factor cannot be turned on. */
  readonly secretKey?: Buffer;
  /** "Require two-factor for everyone" (lib/team/two-factor-rule.ts); missing: not required (scripts, most tests). */
  readonly rule?: TwoFactorRule;
  /** Emails the teammate about a change to their login (lib/team/security-notice.ts); missing: no email. */
  readonly notifier?: SecurityNotifier;
}
