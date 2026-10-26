/**
 * "Email me a code" at the code step: the backup to the authenticator app, offered only while email
 * sending is on. 6 random digits, 10 minutes, used once, bound to this login's challenge (a code asked
 * for in one login does not work in another; ASVS 5.0 6.6.2), at most 3 sent per member in 15 minutes.
 * A wrong code counts like a wrong app code (lib/team/login.ts). NIST SP 800-63B-4 3.1.3.1 does not
 * accept email as an out-of-band authenticator at AAL2: the app stays the main method.
 */
import { randomInt } from "node:crypto";
import { renderEmail } from "../mail/invite-layout.ts";
import { emailFrameOf, valuesWithOrganisation } from "../mail/typed-email.ts";
import { firstNameOf } from "../dashboard/cards.ts";
import type { TeamDeps } from "./deps.ts";
import type { EmailLook, SecurityEmail } from "./email-change.ts";
import { EMAIL_CODE_MINUTES } from "./policy.ts";
import { tryEmailCodeSend } from "./rate-limit.ts";
import type { TeamMember } from "./schema.ts";
import { hashToken, isSecretToken } from "./tokens.ts";

const MINUTE_MS = 60_000;
export const EMAIL_CODE_MS = EMAIL_CODE_MINUTES * MINUTE_MS;
const CODE_DIGITS = 6;
const CODE_RANGE = 10 ** CODE_DIGITS;

export interface EmailCodeMail {
  readonly isMailReady: boolean;
  readonly look: EmailLook;
  readonly send: (message: SecurityEmail) => Promise<void>;
}

/** The stored form: tied to the member and to this login's challenge token. */
const emailCodeHash = (memberId: string, challengeHash: string, code: string) => hashToken(`email-code:${memberId}:${challengeHash}:${code}`);

function loginCodeEmail(member: TeamMember, code: string, look: EmailLook): SecurityEmail {
  const body = [`Hi {{firstName}},`, `Your login code for {{company}}'s assessment reviews is ${code}. It works for ${EMAIL_CODE_MINUTES} minutes, once.`, "If you did not just try to log in, someone knows your password: change it now and tell an owner of your team."].join("\n\n");
  const values = { firstName: firstNameOf(member.name) };
  return { to: member.email, ...renderEmail({ subject: `[{{company}}] Your login code ${code}`, body, buttonLabel: "" }, valuesWithOrganisation(look.organisation, values), emailFrameOf(look, values)) };
}

/** "sent" also says nothing about whether the code arrived; "unavailable" when sending is off or the login has no two-factor. */
export type EmailCodeAnswer = "sent" | "rate-limited" | "unavailable";

/** Emails a fresh code for the login behind `challenge`, replacing an older one; the count of failed codes stays as it is. */
export async function sendLoginEmailCode(deps: TeamDeps, challenge: string, mail: EmailCodeMail): Promise<EmailCodeAnswer> {
  if (!mail.isMailReady || !isSecretToken(challenge)) return "unavailable";
  const challengeHash = hashToken(challenge);
  const found = await deps.store.challenges.find(challengeHash);
  const now = deps.now();
  if (found === null || new Date(found.expiresAt) <= now) return "unavailable";
  const [member, twoFactor] = await Promise.all([deps.store.members.findById(found.memberId), deps.store.twoFactor.find(found.memberId)]);
  if (member === null || twoFactor?.enabledAt == null) return "unavailable";
  if (!(await tryEmailCodeSend(deps, member.id))) return "rate-limited";
  const code = String(randomInt(CODE_RANGE)).padStart(CODE_DIGITS, "0");
  await deps.store.emailCodes.put({ memberId: member.id, codeHash: emailCodeHash(member.id, challengeHash, code), createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + EMAIL_CODE_MS).toISOString() });
  await mail.send(loginCodeEmail(member, code, mail.look));
  return "sent";
}

/** Uses an emailed code of this login, once; false when it is not the live one. */
export async function useEmailCode(deps: TeamDeps, memberId: string, challengeHash: string, code: string): Promise<boolean> {
  return deps.store.emailCodes.consume(memberId, emailCodeHash(memberId, challengeHash, code), deps.now());
}
