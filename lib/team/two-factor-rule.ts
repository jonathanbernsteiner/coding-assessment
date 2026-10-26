/**
 * "Require two-factor for everyone". While it
 * is on, a teammate without two-factor logs in into the set-up step and can use nothing else until it
 * is done; their sessions from before do not count (lib/team/session.ts). Machine accounts (the QA bot,
 * flagged only by `pnpm team:qa-bot`) are exempt. It is never enforced while two-factor cannot be set
 * up here (no SETTINGS_ENCRYPTION_KEY): that would leave nobody able to log in.
 */
import { z } from "zod";
import { logError } from "../log.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import type { TeamDeps } from "./deps.ts";
import { TEAM_MESSAGES, TeamError } from "./errors.ts";
import { confirmPassword } from "./reauth.ts";
import { type Actor, canManageTeam, hasPassword, type TeamMember } from "./schema.ts";

/** Where the rule is kept; the app's reads it from the settings document "security". */
export interface TwoFactorRule {
  /** Whether the owners require it; true when never set. */
  read(): Promise<boolean>;
  write(isRequired: boolean): Promise<void>;
}

const SECURITY_KEY = "security";
const securitySchema = z.object({ requireTwoFactor: z.boolean() });

export function settingsTwoFactorRule(settings: SettingsRepository): TwoFactorRule {
  return {
    async read() {
      try {
        const stored = securitySchema.safeParse(await settings.read(SECURITY_KEY));
        return stored.success ? stored.data.requireTwoFactor : true;
      } catch (error: unknown) {
        // On, the safe side: a teammate without two-factor is asked to set it up rather than let in.
        logError("Read the two-factor rule; treating it as on", error);
        return true;
      }
    },
    write: (isRequired) => settings.write(SECURITY_KEY, { requireTwoFactor: isRequired }),
  };
}

export interface RuleStatus {
  /** What the owners chose. */
  readonly isRequired: boolean;
  /** Two-factor can be set up here (SETTINGS_ENCRYPTION_KEY is set). */
  readonly isAvailable: boolean;
}

export async function twoFactorRuleStatus(deps: TeamDeps): Promise<RuleStatus> {
  return { isRequired: deps.rule === undefined ? false : await deps.rule.read(), isAvailable: deps.secretKey !== undefined };
}

/** Whether this member must have two-factor to log in: the rule is on and can be met, and they are no machine account. */
export async function isTwoFactorRequiredFor(deps: TeamDeps, member: TeamMember): Promise<boolean> {
  if (member.isMachine === true || deps.secretKey === undefined || deps.rule === undefined) return false;
  return deps.rule.read();
}

/** The members whose logins the rule would refuse right now: a password, no two-factor, no machine account. */
async function membersWithoutTwoFactor(deps: TeamDeps): Promise<readonly TeamMember[]> {
  const [members, withTwoFactor] = await Promise.all([deps.store.members.list(), deps.store.twoFactor.listEnabled()]);
  const enabled = new Set(withTwoFactor);
  return members.filter((member) => hasPassword(member) && member.isMachine !== true && !enabled.has(member.id));
}

/**
 * An owner switches the rule. On: the teammates without it are logged out and set it up at their next login.
 * Off: after the current password, so a borrowed session cannot quietly drop it. Answers how many teammates
 * were logged out.
 */
export async function setTwoFactorRule(deps: TeamDeps, actor: Actor, isRequired: boolean, password: string | undefined, address: string): Promise<number> {
  if (!canManageTeam(actor)) throw new TeamError(TEAM_MESSAGES.ownersOnly);
  if (deps.rule === undefined) throw new TeamError(TEAM_MESSAGES.unexpected);
  if (actor.kind !== "member") throw new TeamError(TEAM_MESSAGES.ownLoginOnly);
  if (!isRequired) {
    await confirmPassword(deps, actor.member, password ?? "", address);
    await deps.rule.write(false);
    return 0;
  }
  if (deps.secretKey === undefined) throw new TeamError(TEAM_MESSAGES.ruleNeedsKey);
  if (!(await deps.store.twoFactor.listEnabled()).includes(actor.member.id)) throw new TeamError(TEAM_MESSAGES.ruleOwnFirst);
  await deps.rule.write(true);
  const outside = await membersWithoutTwoFactor(deps);
  await Promise.all(outside.map((member) => deps.store.sessions.removeAllOf(member.id)));
  return outside.length;
}
