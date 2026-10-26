import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_SETTINGS } from "../lib/mail/email-settings.ts";
import type { SecurityEmail } from "../lib/team/email-change.ts";
import { logIn, logInWithCode } from "../lib/team/login.ts";
import { changePassword } from "../lib/team/profile.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import type { TeamDeps } from "../lib/team/deps.ts";
import { stepAt, totpCode } from "../lib/team/totp.ts";
import { beginEnrolment, confirmEnrolment, resetTwoFactorFor } from "../lib/team/two-factor.ts";
import { ADDRESS, addActiveMember, createTeamContext, OWNER, REVIEWER, type TeamTestContext } from "./team-helpers.ts";

const asMember = (member: TeamMember): Actor => ({ kind: "member", member });

/** NIST SP 800-63B-4 4.6: the teammate hears about changes to their login. */
describe("security notices by email", () => {
  let ctx: TeamTestContext;
  let deps: TeamDeps;
  let sent: SecurityEmail[];
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    sent = [];
    deps = { ...ctx.deps, notifier: { look: async () => DEFAULT_EMAIL_SETTINGS, send: async (message) => void sent.push(message) } };
    reviewer = await addActiveMember(deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  it("tells the teammate about a new password, a used recovery code and an owner's two-factor reset", async () => {
    const owner = await addActiveMember(deps, OWNER);
    const { secret } = await beginEnrolment(deps, asMember(reviewer));
    const { recoveryCodes } = await confirmEnrolment(deps, asMember(reviewer), totpCode(secret, stepAt(ctx.clock.now())), REVIEWER.password, ADDRESS);
    const outcome = await logIn(deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS });
    const challenge = !outcome.ok && outcome.reason === "code-needed" ? outcome.challenge : "";
    expect((await logInWithCode(deps, { challenge, code: recoveryCodes[0] ?? "", address: ADDRESS })).ok).toBe(true);
    await resetTwoFactorFor(deps, asMember(owner), reviewer.id);
    await changePassword(deps, asMember(reviewer), REVIEWER.password, "a brand new passphrase", ADDRESS);
    expect(sent.map(({ to, subject }) => [to, subject])).toEqual([
      [REVIEWER.email, "[Coding Assessment] A recovery code was used"],
      [REVIEWER.email, "[Coding Assessment] Your two-factor was reset"],
      [REVIEWER.email, "[Coding Assessment] Your password was changed"],
    ]);
    expect(sent[0]?.text).toContain("If this was not you, change your password now");
  });

  it("never stops the change when the email fails", async () => {
    const failing = { ...deps, notifier: { look: async () => DEFAULT_EMAIL_SETTINGS, send: async () => { throw new Error("Resend is down"); } } };
    await expect(changePassword(failing, asMember(reviewer), REVIEWER.password, "another new passphrase", ADDRESS)).resolves.toMatchObject({ member: { id: reviewer.id } });
  });
});
