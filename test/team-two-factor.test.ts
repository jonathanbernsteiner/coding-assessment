import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { LOGIN_CODE_MS, logIn, logInWithCode } from "../lib/team/login.ts";
import { MAX_FAILURES_PER_ACCOUNT, RECOVERY_CODE_COUNT } from "../lib/team/policy.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { actorOf } from "../lib/team/session.ts";
import { completeSetup, issueLink } from "../lib/team/setup-links.ts";
import { hashToken } from "../lib/team/tokens.ts";
import { stepAt, totpCode } from "../lib/team/totp.ts";
import { beginEnrolment, confirmEnrolment, disableTwoFactor, renewRecoveryCodes, resetTwoFactorFor, twoFactorStatus } from "../lib/team/two-factor.ts";
import { ADDRESS, addActiveMember, createTeamContext, ORIGIN, OWNER, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const STEP_MS = 30_000;
const asMember = (member: TeamMember): Actor => ({ kind: "member", member });

describe("two-factor", () => {
  let ctx: TeamTestContext;
  let reviewer: TeamMember;
  let owner: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    owner = await addActiveMember(ctx.deps, OWNER);
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  const codeNow = (secret: string, offset = 0) => totpCode(secret, stepAt(ctx.clock.now()) + offset);

  /** Turns two-factor on for the reviewer: the key and the recovery codes. */
  async function enrolReviewer(): Promise<{ readonly secret: string; readonly codes: readonly string[] }> {
    const { secret } = await beginEnrolment(ctx.deps, asMember(reviewer));
    const { recoveryCodes } = await confirmEnrolment(ctx.deps, asMember(reviewer), codeNow(secret), REVIEWER.password, ADDRESS);
    ctx.clock.advance(STEP_MS);
    return { secret, codes: recoveryCodes };
  }

  async function challengeOf(email: string, password: string): Promise<string> {
    const outcome = await logIn(ctx.deps, { email, password, address: ADDRESS });
    if (outcome.ok || outcome.reason !== "code-needed") throw new Error(`Expected the code step, got ${JSON.stringify(outcome)}`);
    return outcome.challenge;
  }

  it("enrols with a QR link, turns on only with a matching code, and hands out recovery codes once", async () => {
    const { secret, uri } = await beginEnrolment(ctx.deps, asMember(reviewer));
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain(encodeURIComponent(REVIEWER.email));
    expect((await twoFactorStatus(ctx.deps, reviewer.id)).isOn).toBe(false);
    await expect(confirmEnrolment(ctx.deps, asMember(reviewer), "000000", REVIEWER.password, ADDRESS)).rejects.toThrow(TEAM_MESSAGES.enrolCode);
    await expect(confirmEnrolment(ctx.deps, asMember(reviewer), codeNow(secret), "a borrowed session's guess", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    expect((await twoFactorStatus(ctx.deps, reviewer.id)).isOn).toBe(false);
    const other = await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS });
    const done = await confirmEnrolment(ctx.deps, asMember(reviewer), codeNow(secret), REVIEWER.password, ADDRESS);
    expect(done.recoveryCodes).toHaveLength(RECOVERY_CODE_COUNT);
    for (const code of done.recoveryCodes) expect(code).toMatch(/^[a-z2-7]{4}(-[a-z2-7]{4}){5}$/);
    expect(new Set(done.recoveryCodes).size).toBe(RECOVERY_CODE_COUNT);
    expect(await twoFactorStatus(ctx.deps, reviewer.id)).toEqual({ isOn: true, recoveryCodesLeft: RECOVERY_CODE_COUNT, isAvailable: true });
    expect(await actorOf(ctx.deps, other.ok ? other.cookie : undefined)).toBeNull();
    expect(await actorOf(ctx.deps, done.cookie)).toMatchObject({ kind: "member", member: { id: reviewer.id } });
    await expect(beginEnrolment(ctx.deps, asMember(reviewer))).rejects.toThrow(TEAM_MESSAGES.twoFactorAlreadyOn);
  });

  it("stores the key sealed and the recovery codes hashed, never in the clear", async () => {
    const { secret, codes } = await enrolReviewer();
    const file = await readFile(join(ctx.dataDir, "team.json"), "utf8");
    expect(file).not.toContain(secret);
    for (const code of codes) expect(file).not.toContain(code);
    expect(file).toContain('"sealedSecret": "v1.');
  });

  it("asks for the code after a matching password, and logs in only with it", async () => {
    const { secret } = await enrolReviewer();
    const challenge = await challengeOf(REVIEWER.email, REVIEWER.password);
    expect(await ctx.store.challenges.find(challenge)).toBeNull();
    expect(await ctx.store.challenges.find(hashToken(challenge))).toMatchObject({ memberId: reviewer.id });
    expect(await logInWithCode(ctx.deps, { challenge, code: "123456", address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
    const outcome = await logInWithCode(ctx.deps, { challenge, code: codeNow(secret), address: ADDRESS });
    expect(outcome).toMatchObject({ ok: true, factor: "app" });
    expect(await actorOf(ctx.deps, outcome.ok ? outcome.cookie : undefined)).toMatchObject({ kind: "member", member: { id: reviewer.id } });
    expect(await logInWithCode(ctx.deps, { challenge, code: codeNow(secret), address: ADDRESS })).toEqual({ ok: false, reason: "expired" });
    expect(await logIn(ctx.deps, { email: REVIEWER.email, password: "wrong password here", address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
  });

  it("never takes the same code twice, not even in another login", async () => {
    const { secret } = await enrolReviewer();
    const code = codeNow(secret);
    expect((await logInWithCode(ctx.deps, { challenge: await challengeOf(REVIEWER.email, REVIEWER.password), code, address: ADDRESS })).ok).toBe(true);
    expect(await logInWithCode(ctx.deps, { challenge: await challengeOf(REVIEWER.email, REVIEWER.password), code, address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
  });

  it("lets the code step expire after five minutes", async () => {
    const { secret } = await enrolReviewer();
    const challenge = await challengeOf(REVIEWER.email, REVIEWER.password);
    ctx.clock.advance(LOGIN_CODE_MS);
    expect(await logInWithCode(ctx.deps, { challenge, code: codeNow(secret), address: ADDRESS })).toEqual({ ok: false, reason: "expired" });
    expect(await logInWithCode(ctx.deps, { challenge: "not a token", code: codeNow(secret), address: ADDRESS })).toEqual({ ok: false, reason: "expired" });
  });

  it("locks the account after five wrong codes, and logging in again does not reset the count", async () => {
    const { secret } = await enrolReviewer();
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT - 1; attempt += 1) {
      const challenge = await challengeOf(REVIEWER.email, REVIEWER.password);
      expect(await logInWithCode(ctx.deps, { challenge, code: "000000", address: `198.51.100.${attempt}` })).toEqual({ ok: false, reason: "wrong-code" });
    }
    const challenge = await challengeOf(REVIEWER.email, REVIEWER.password);
    expect(await logInWithCode(ctx.deps, { challenge, code: "000000", address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
    expect(await logInWithCode(ctx.deps, { challenge, code: codeNow(secret), address: ADDRESS })).toEqual({ ok: false, reason: "rate-limited" });
    expect(await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).toEqual({ ok: false, reason: "rate-limited" });
  });

  it("logs in once with each recovery code, also without SETTINGS_ENCRYPTION_KEY", async () => {
    const { secret, codes } = await enrolReviewer();
    const keyless = { ...ctx.deps, secretKey: undefined };
    const [first = "", second = ""] = codes;
    const login = async (code: string) => logInWithCode(keyless, { challenge: await challengeOf(REVIEWER.email, REVIEWER.password), code, address: ADDRESS });
    expect(await login(first.toUpperCase().replaceAll("-", " "))).toMatchObject({ ok: true, factor: "recovery-code" });
    expect(await login(first)).toEqual({ ok: false, reason: "wrong-code" });
    expect(await login(codeNow(secret))).toEqual({ ok: false, reason: "wrong-code" });
    expect(await login(second)).toMatchObject({ ok: true });
    expect((await twoFactorStatus(ctx.deps, reviewer.id)).recoveryCodesLeft).toBe(RECOVERY_CODE_COUNT - 2);
  });

  it("does not let another member's recovery code in", async () => {
    const { codes } = await enrolReviewer();
    const { secret } = await beginEnrolment(ctx.deps, asMember(owner));
    await confirmEnrolment(ctx.deps, asMember(owner), codeNow(secret), OWNER.password, ADDRESS);
    ctx.clock.advance(STEP_MS);
    expect(await logInWithCode(ctx.deps, { challenge: await challengeOf(OWNER.email, OWNER.password), code: codes[0] ?? "", address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
  });

  it("turns off and renews recovery codes only with the current password", async () => {
    const { codes } = await enrolReviewer();
    await expect(renewRecoveryCodes(ctx.deps, asMember(reviewer), "not my password", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    const fresh = await renewRecoveryCodes(ctx.deps, asMember(reviewer), REVIEWER.password, ADDRESS);
    expect(fresh).toHaveLength(RECOVERY_CODE_COUNT);
    expect(await logInWithCode(ctx.deps, { challenge: await challengeOf(REVIEWER.email, REVIEWER.password), code: codes[0] ?? "", address: ADDRESS })).toEqual({ ok: false, reason: "wrong-code" });
    await expect(disableTwoFactor(ctx.deps, asMember(reviewer), "not my password", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    await disableTwoFactor(ctx.deps, asMember(reviewer), REVIEWER.password, ADDRESS);
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
    expect(await ctx.store.twoFactor.countRecoveryCodes(reviewer.id)).toBe(0);
  });

  it("lets an owner reset a teammate's two-factor, which logs them out; never a reviewer, never one's own", async () => {
    await enrolReviewer();
    const challenge = await challengeOf(REVIEWER.email, REVIEWER.password);
    await expect(resetTwoFactorFor(ctx.deps, asMember(reviewer), owner.id)).rejects.toThrow(TEAM_MESSAGES.ownersOnly);
    await expect(resetTwoFactorFor(ctx.deps, asMember(owner), owner.id)).rejects.toThrow(TEAM_MESSAGES.notYourself);
    const session = await ctx.store.sessions.insert({ tokenHash: "b".repeat(64), memberId: reviewer.id, createdAt: ctx.clock.now().toISOString(), expiresAt: new Date(ctx.clock.now().getTime() + 3_600_000).toISOString() });
    expect(session).toBeUndefined();
    expect(await resetTwoFactorFor(ctx.deps, asMember(owner), reviewer.id)).toMatchObject({ id: reviewer.id });
    expect(await ctx.store.sessions.find("b".repeat(64))).toBeNull();
    expect(await ctx.store.challenges.find(hashToken(challenge))).toBeNull();
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
    await expect(resetTwoFactorFor(ctx.deps, asMember(owner), reviewer.id)).rejects.toThrow(TEAM_MESSAGES.twoFactorOff);
  });

  it("asks for the code after a reset link too: a mailbox alone never logs anyone in", async () => {
    const { secret } = await enrolReviewer();
    const token = tokenOfLink((await issueLink(ctx.deps, reviewer, "reset", ORIGIN)).url);
    const done = await completeSetup(ctx.deps, token, "an entirely new passphrase");
    expect(done?.login.kind).toBe("code");
    const challenge = done?.login.kind === "code" ? done.login.challenge : "";
    expect((await logInWithCode(ctx.deps, { challenge, code: codeNow(secret), address: ADDRESS })).ok).toBe(true);
  });

  it("cannot be turned on without SETTINGS_ENCRYPTION_KEY, nor by the shared login", async () => {
    const keyless = await createTeamContext({ withoutSecretKey: true });
    try {
      const member = await addActiveMember(keyless.deps, REVIEWER);
      await expect(beginEnrolment(keyless.deps, asMember(member))).rejects.toThrow(TEAM_MESSAGES.twoFactorUnavailable);
      expect((await twoFactorStatus(keyless.deps, member.id)).isAvailable).toBe(false);
    } finally {
      await keyless.cleanup();
    }
    await expect(beginEnrolment(ctx.deps, { kind: "break-glass" })).rejects.toThrow(TEAM_MESSAGES.ownLoginOnly);
  });
});

describe("two-factor over a day", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
  });
  afterEach(() => ctx.cleanup());

  it("stops taking codes after ten wrong ones in a day, also across 15 minute windows, until a day has passed", async () => {
    const reviewer = await addActiveMember(ctx.deps, REVIEWER);
    const { secret } = await beginEnrolment(ctx.deps, asMember(reviewer));
    await confirmEnrolment(ctx.deps, asMember(reviewer), totpCode(secret, stepAt(ctx.clock.now())), REVIEWER.password, ADDRESS);
    const challenge = async () => {
      const outcome = await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS });
      return !outcome.ok && outcome.reason === "code-needed" ? outcome.challenge : "";
    };
    for (let round = 0; round < 2; round += 1) {
      for (let attempt = 0; attempt < 5; attempt += 1) expect((await logInWithCode(ctx.deps, { challenge: await challenge(), code: "000000", address: ADDRESS })).ok).toBe(false);
      ctx.clock.advance(16 * 60_000);
    }
    const right = { challenge: await challenge(), code: totpCode(secret, stepAt(ctx.clock.now())), address: ADDRESS };
    expect(await logInWithCode(ctx.deps, right)).toEqual({ ok: false, reason: "code-locked" });
    ctx.clock.advance(24 * 3_600_000);
    expect((await logInWithCode(ctx.deps, { challenge: await challenge(), code: totpCode(secret, stepAt(ctx.clock.now())), address: ADDRESS })).ok).toBe(true);
  });
});
