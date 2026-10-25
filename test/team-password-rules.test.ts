import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { logIn } from "../lib/team/login.ts";
import { MAX_FAILURES_PER_ACCOUNT } from "../lib/team/policy.ts";
import { WEAK_PASSWORD_MESSAGE, weakPasswordProblem } from "../lib/team/password-strength.ts";
import { changePassword, updateProfile } from "../lib/team/profile.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { completeSetup, issueLink, openLink } from "../lib/team/setup-links.ts";
import { ADDRESS, addActiveMember, createTeamContext, MAIL_OFF, ORIGIN, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const OWNER_OF = { email: "max.mustermann@example.org", name: "Max Mustermann" };
const asMember = (member: TeamMember): Actor => ({ kind: "member", member });

describe("guessable passwords", () => {
  it("refuses the breach list, runs, repeats, common words with digits and the person's own name or email", () => {
    for (const weak of ["password1234", "Password1234!", "P@ssw0rd1234", "123456789012", "qwertzuiop12", "abcdefghijkl", "zyxwvutsrqpo", "abcabcabcabc", "aaaaaaaaaaaa", "Welcome2026!!", "Sommer2026!!", "Assessment12345678", "MaxMustermann1", "max.mustermann2026", "mustermann!!!!!", "qwerty 123456"]) {
      expect(weakPasswordProblem(weak, OWNER_OF), weak).toBe(WEAK_PASSWORD_MESSAGE);
    }
  });

  it("takes passphrases and random passwords", () => {
    for (const fine of ["correct horse battery staple", "blue lantern under sixteen trees", "Gx7#pQ2!mZ9w", "a supabase passphrase", "Coding Assessment hires wonderful people"]) {
      expect(weakPasswordProblem(fine, OWNER_OF), fine).toBeNull();
    }
  });
});

describe("password and email changes", () => {
  let ctx: TeamTestContext;
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  it("refuses a guessable or unchanged new password, and keeps the reset link usable after a weak one", async () => {
    await expect(changePassword(ctx.deps, asMember(reviewer), REVIEWER.password, "password1234", ADDRESS)).rejects.toThrow(WEAK_PASSWORD_MESSAGE);
    await expect(changePassword(ctx.deps, asMember(reviewer), REVIEWER.password, REVIEWER.password, ADDRESS)).rejects.toThrow(TEAM_MESSAGES.samePassword);
    const token = tokenOfLink((await issueLink(ctx.deps, reviewer, "reset", ORIGIN)).url);
    await expect(completeSetup(ctx.deps, token, "123456789012")).rejects.toThrow(WEAK_PASSWORD_MESSAGE);
    expect(await openLink(ctx.deps, token)).not.toBeNull();
  });

  it("puts wrong current passwords behind the login rate limit", async () => {
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT; attempt += 1) {
      await expect(changePassword(ctx.deps, asMember(reviewer), "a wrong guess", "a fresh passphrase here", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    }
    await expect(changePassword(ctx.deps, asMember(reviewer), REVIEWER.password, "a fresh passphrase here", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.rateLimited);
    expect(await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).toEqual({ ok: false, reason: "rate-limited" });
  });

  it("needs the current password for a new login email, not for a new name", async () => {
    const renamed = await updateProfile(ctx.deps, asMember(reviewer), { firstName: "Maximilian", lastName: "Reviewer", email: REVIEWER.email }, ADDRESS, MAIL_OFF);
    expect(renamed).toMatchObject({ member: { name: "Maximilian Reviewer" }, emailChange: null });
    await expect(updateProfile(ctx.deps, asMember(reviewer), { firstName: "Max", lastName: "", email: "taken.over@evil.test" }, ADDRESS, MAIL_OFF)).rejects.toThrow(TEAM_MESSAGES.emailNeedsPassword);
    await expect(updateProfile(ctx.deps, asMember(reviewer), { firstName: "Max", lastName: "", email: "taken.over@evil.test", currentPassword: "a wrong guess" }, ADDRESS, MAIL_OFF)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    expect(await ctx.store.members.findByEmail("taken.over@evil.test")).toBeNull();
    expect((await ctx.store.members.findById(reviewer.id))?.name).toBe("Maximilian Reviewer");
  });
});
