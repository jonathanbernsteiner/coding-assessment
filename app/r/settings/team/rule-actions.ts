"use server";

import { z } from "zod";
import { RULE_TEXT } from "../../../../components/team/security-texts.ts";
import { clientAddress } from "../../../../lib/server/reviewer-session.ts";
import { MAX_PASSWORD_LENGTH } from "../../../../lib/team/policy.ts";
import { setTwoFactorRule } from "../../../../lib/team/two-factor-rule.ts";
import { guardedTeam } from "../guarded.ts";
import { type Failure, failure } from "../../../../lib/server/action-failure.ts";

export type RuleResult = { readonly ok: true; readonly message: string } | Failure;

const switchSchema = z.boolean();
const passwordSchema = z.string().max(MAX_PASSWORD_LENGTH).optional();

/** Owners: on (own two-factor first; the teammates without it are logged out) or off (after the password). */
export async function setTwoFactorRuleAction(rawIsRequired: unknown, rawPassword: unknown): Promise<RuleResult> {
  const isRequired = switchSchema.safeParse(rawIsRequired);
  const password = passwordSchema.safeParse(typeof rawPassword === "string" ? rawPassword : undefined);
  if (!isRequired.success || !password.success) return failure(RULE_TEXT.unavailable);
  return guardedTeam("Two-factor rule", async (deps, actor) => {
    const loggedOut = await setTwoFactorRule(deps, actor, isRequired.data, password.data, await clientAddress());
    return { ok: true, message: isRequired.data ? RULE_TEXT.turnedOn(loggedOut) : RULE_TEXT.turnedOff } as const;
  });
}
