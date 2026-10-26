import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_SETTINGS } from "../lib/mail/email-settings.ts";
import type { SecurityEmail } from "../lib/team/email-change.ts";
import { EMAIL_CODE_MS, sendLoginEmailCode } from "../lib/team/email-codes.ts";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { logIn, logInWithCode } from "../lib/team/login.ts";
import { beginLoginSetup, confirmLoginSetup, finishLoginSetup } from "../lib/team/login-setup.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { actorOf, startSession } from "../lib/team/session.ts";
import { completeSetup, issueLink } from "../lib/team/setup-links.ts";
import { stepAt, totpCode } from "../lib/team/totp.ts";
import { beginEnrolment, confirmEnrolment, disableTwoFactor, resetTwoFactorFor } from "../lib/team/two-factor.ts";
import { setTwoFactorRule } from "../lib/team/two-factor-rule.ts";
import { ADDRESS, addActiveMember, createTeamContext, ORIGIN, OWNER, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const asMember = (member: TeamMember): Actor => ({ kind: "member", member });
const STEP_MS = 30_000;

describe("two-factor required for everyone", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext({ requireTwoFactor: true });
    owner = await addActiveMember(ctx.deps, OWNER);
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  const codeNow = (secret: string) => totpCode(secret, stepAt(ctx.clock.now()));
  async function challengeOf(email: string, password: string, step: "code" | "setup"): Promise<string> {
    const outcome = await logIn(ctx.deps, { email, password, address: ADDRESS });
    if (outcome.ok || outcome.reason !== "code-needed" || outcome.step !== step) throw new Error(`Expected the ${step} step, got ${JSON.stringify(outcome)}`);
    return outcome.challenge;
  }
  async function enrolOwner(): Promise<string> {
    const { secret } = await beginEnrolment(ctx.deps, asMember(owner));
    await confirmEnrolment(ctx.deps, asMember(owner), codeNow(secret), OWNER.password, ADDRESS);
    ctx.clock.advance(STEP_MS);
    return secret;
  }

  it("sends a teammate without two-factor into the set-up step, and only a finished set-up logs in", async () => {
    const challenge = await challengeOf(REVIEWER.email, REVIEWER.password, "setup");
    expect(await logInWithCode(ctx.deps, { challenge, code: "123456", address: ADDRESS })).toEqual({ ok: false, reason: "setup-needed" });
    await expect(finishLoginSetup(ctx.deps, challenge)).rejects.toThrow(TEAM_MESSAGES.setupNotDone);
    const { secret } = await beginLoginSetup(ctx.deps, challenge);
    await expect(confirmLoginSetup(ctx.deps, challenge, "000000", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.enrolCode);
    const codes = await confirmLoginSetup(ctx.deps, challenge, codeNow(secret), ADDRESS);
    expect(codes).toHaveLength(10);
    const cookie = await finishLoginSetup(ctx.deps, challenge);
    expect(await actorOf(ctx.deps, cookie)).toMatchObject({ kind: "member", member: { id: reviewer.id } });
    await expect(finishLoginSetup(ctx.deps, challenge)).rejects.toThrow(TEAM_MESSAGES.codeExpired);
  });

  it("does not count a session of a teammate without two-factor, and exempts a machine account", async () => {
    const before = await startSession(ctx.deps, reviewer);
    expect(await actorOf(ctx.deps, before)).toBeNull();
    await ctx.store.members.update(reviewer.id, { isMachine: true });
    expect(await actorOf(ctx.deps, before)).toMatchObject({ kind: "member" });
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
  });

  it("leads a setup or reset link into the set-up step too, never straight in", async () => {
    const token = tokenOfLink((await issueLink(ctx.deps, reviewer, "reset", ORIGIN)).url);
    const done = await completeSetup(ctx.deps, token, "a brand new passphrase");
    expect(done?.login.kind).toBe("code");
  });

  it("refuses turning two-factor off while it is required; an owner's reset sends the teammate back through set-up", async () => {
    const { secret } = await beginEnrolment(ctx.deps, asMember(reviewer));
    await confirmEnrolment(ctx.deps, asMember(reviewer), codeNow(secret), REVIEWER.password, ADDRESS);
    await expect(disableTwoFactor(ctx.deps, asMember(reviewer), REVIEWER.password, ADDRESS)).rejects.toThrow(TEAM_MESSAGES.twoFactorRequired);
    await resetTwoFactorFor(ctx.deps, { kind: "break-glass" }, reviewer.id);
    await challengeOf(REVIEWER.email, REVIEWER.password, "setup");
  });

  it("lets only an owner with two-factor turn the rule on, logs the others out, and asks the password to turn it off", async () => {
    const free = await createTeamContext({ requireTwoFactor: false });
    try {
      const boss = await addActiveMember(free.deps, OWNER);
      const max = await addActiveMember(free.deps, REVIEWER);
      const maxSession = await startSession(free.deps, max);
      await expect(setTwoFactorRule(free.deps, asMember(max), true, undefined, ADDRESS)).rejects.toThrow(TEAM_MESSAGES.ownersOnly);
      await expect(setTwoFactorRule(free.deps, asMember(boss), true, undefined, ADDRESS)).rejects.toThrow(TEAM_MESSAGES.ruleOwnFirst);
      const { secret } = await beginEnrolment(free.deps, asMember(boss));
      await confirmEnrolment(free.deps, asMember(boss), totpCode(secret, stepAt(free.clock.now())), OWNER.password, ADDRESS);
      expect(await setTwoFactorRule(free.deps, asMember(boss), true, undefined, ADDRESS)).toBe(1);
      expect(await actorOf(free.deps, maxSession)).toBeNull();
      await expect(setTwoFactorRule(free.deps, asMember(boss), false, "a wrong guess", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
      expect(await setTwoFactorRule(free.deps, asMember(boss), false, OWNER.password, ADDRESS)).toBe(0);
      expect(await free.deps.rule?.read()).toBe(false);
    } finally {
      await free.cleanup();
    }
  });

  it("cannot be met, so is not enforced, without SETTINGS_ENCRYPTION_KEY", async () => {
    const keyless = await createTeamContext({ requireTwoFactor: true, withoutSecretKey: true });
    try {
      await addActiveMember(keyless.deps, REVIEWER);
      expect((await logIn(keyless.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
    } finally {
      await keyless.cleanup();
    }
  });

  describe("codes by email", () => {
    let sent: SecurityEmail[];
    const mail = (isMailReady: boolean) => ({ isMailReady, look: DEFAULT_EMAIL_SETTINGS, send: async (message: SecurityEmail) => void sent.push(message) });
    const codeIn = (message: SecurityEmail | undefined) => /code for .* is (\d{6})/.exec(message?.text ?? "")?.[1] ?? "";
    beforeEach(() => {
      sent = [];
    });

    it("are offered only with email on and two-factor set up, log in once, and only in the login they were asked for", async () => {
      await enrolOwner();
      const challenge = await challengeOf(OWNER.email, OWNER.password, "code");
      expect(await sendLoginEmailCode(ctx.deps, challenge, mail(false))).toBe("unavailable");
      const setupChallenge = await challengeOf(REVIEWER.email, REVIEWER.password, "setup");
      expect(await sendLoginEmailCode(ctx.deps, setupChallenge, mail(true))).toBe("unavailable");
      expect(await sendLoginEmailCode(ctx.deps, challenge, mail(true))).toBe("sent");
      const code = codeIn(sent[0]);
      expect(code).toMatch(/^\d{6}$/);
      expect(sent[0]?.to).toBe(OWNER.email);
      const other = await challengeOf(OWNER.email, OWNER.password, "code");
      expect(await logInWithCode(ctx.deps, { challenge: other, code, address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
      expect(await logInWithCode(ctx.deps, { challenge, code, address: ADDRESS })).toMatchObject({ ok: true, factor: "email" });
      const again = await challengeOf(OWNER.email, OWNER.password, "code");
      expect(await logInWithCode(ctx.deps, { challenge: again, code, address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
    });

    it("stop working after 10 minutes, and at most 3 go out in 15 minutes", async () => {
      await enrolOwner();
      const challenge = await challengeOf(OWNER.email, OWNER.password, "code");
      for (let i = 0; i < 3; i += 1) expect(await sendLoginEmailCode(ctx.deps, challenge, mail(true))).toBe("sent");
      expect(await sendLoginEmailCode(ctx.deps, challenge, mail(true))).toBe("rate-limited");
      ctx.clock.advance(EMAIL_CODE_MS);
      expect(await logInWithCode(ctx.deps, { challenge, code: codeIn(sent[2]), address: ADDRESS })).not.toMatchObject({ ok: true });
    });
  });
});

describe("rate limits under a parallel burst (security review, finding 5)", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
    await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  it("checks at most five passwords of 20 sent at once, from 20 addresses", async () => {
    const outcomes = await Promise.all(Array.from({ length: 20 }, (_, i) => logIn(ctx.deps, { email: REVIEWER.email, password: `wrong guess ${i}`, address: `198.51.100.${i}` })));
    expect(outcomes.filter((outcome) => !outcome.ok && outcome.reason === "failed").length).toBeLessThanOrEqual(5);
    expect(outcomes.filter((outcome) => !outcome.ok && outcome.reason === "rate-limited").length).toBeGreaterThanOrEqual(15);
  });

  it("checks at most ten codes a day of 30 sent at once", async () => {
    const member = await addActiveMember(ctx.deps, OWNER);
    const { secret } = await beginEnrolment(ctx.deps, asMember(member));
    await confirmEnrolment(ctx.deps, asMember(member), totpCode(secret, stepAt(ctx.clock.now())), OWNER.password, ADDRESS);
    const challenges = await Promise.all(Array.from({ length: 30 }, async (_, i) => {
      const outcome = await logIn(ctx.deps, { email: OWNER.email, password: OWNER.password, address: `203.0.113.${i}` });
      return !outcome.ok && outcome.reason === "code-needed" ? outcome.challenge : "";
    }));
    const outcomes = await Promise.all(challenges.map((challenge, i) => logInWithCode(ctx.deps, { challenge, code: "000000", address: `192.0.2.${i}` })));
    expect(outcomes.filter((outcome) => !outcome.ok && outcome.reason === "wrong-code").length).toBeLessThanOrEqual(10);
  });
});
