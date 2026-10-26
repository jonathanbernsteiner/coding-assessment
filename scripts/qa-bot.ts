/**
 * The QA bot teammate the automated runs log in as: added as a reviewer if missing, then its password set
 * through the app's own one-time link (issueLink, then completeSetup, as /r/setup/<token> does).
 */
import { randomBytes } from "node:crypto";
import { QA_BOT } from "../e2e/reviewer-logins.ts";
import type { TeamDeps } from "../lib/team/deps.ts";
import { createMember } from "../lib/team/members.ts";
import { verifyPassword } from "../lib/team/password.ts";
import { hasPassword, type TeamMember } from "../lib/team/schema.ts";
import { completeSetup, issueLink } from "../lib/team/setup-links.ts";

/** 32 random bytes as base64url: 43 characters, far above the 12 the app asks for. */
const PASSWORD_BYTES = 32;

export const newBotPassword = (): string => randomBytes(PASSWORD_BYTES).toString("base64url");

/** The token at the end of a setup link's path. */
export function tokenOfSetupUrl(url: string): string {
  const token = new URL(url).pathname.split("/").at(-1) ?? "";
  if (token === "") throw new Error("The setup link has no token");
  return token;
}

async function botMember(deps: TeamDeps): Promise<TeamMember> {
  const existing = await deps.store.members.findByEmail(QA_BOT.email);
  if (existing === null) return createMember(deps, { name: QA_BOT.name, email: QA_BOT.email, role: QA_BOT.role });
  if (existing.role !== QA_BOT.role) throw new Error(`${QA_BOT.email} is on the team as ${existing.role}; the QA bot must be a ${QA_BOT.role}. Change it on the Team page first.`);
  return existing;
}

/** True when the bot is on the team as a reviewer and a machine account, `password` is its password, and it logs in without a two-factor code. */
export async function isBotPassword(deps: TeamDeps, password: string): Promise<boolean> {
  const member = await deps.store.members.findByEmail(QA_BOT.email);
  if (member === null || member.role !== QA_BOT.role || member.passwordHash === null || member.isMachine !== true) return false;
  if ((await deps.store.twoFactor.find(member.id)) !== null) return false;
  return verifyPassword(password, member.passwordHash);
}

/**
 * Adds the bot if needed and sets `password` through a one-time link. Returns the member with its new
 * hash. The bot never has two-factor: the automated runs cannot type a code, so any is removed first,
 * and it is marked a machine account, exempt from "Require two-factor for everyone". This is the only
 * place that sets the flag (never the app, never an email pattern).
 */
export async function setUpBot(deps: TeamDeps, password: string, origin: string): Promise<TeamMember> {
  const member = await botMember(deps);
  await deps.store.twoFactor.remove(member.id);
  if (!(await deps.store.members.update(member.id, { isMachine: true }))) throw new Error("The QA bot disappeared while being marked a machine account");
  const link = await issueLink(deps, member, hasPassword(member) ? "reset" : "setup", origin);
  const done = await completeSetup(deps, tokenOfSetupUrl(link.url), password);
  if (done === null) throw new Error("The QA bot's setup link stopped working before it was used");
  return done.member;
}
