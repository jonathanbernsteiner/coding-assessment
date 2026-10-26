import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { breakGlassCookie, isBreakGlassCookie, isBreakGlassPassword, loginOptions } from "../lib/team/break-glass.ts";
import { logIn } from "../lib/team/login.ts";
import { changeRole, createMember, removeMember } from "../lib/team/members.ts";
import { LOGIN_WINDOW_MINUTES, MAX_FAILURES_PER_ACCOUNT, MAX_FAILURES_PER_ADDRESS } from "../lib/team/policy.ts";
import { actorOf, endSession, SESSION_IDLE_MS, SESSION_MS } from "../lib/team/session.ts";
import { hashToken } from "../lib/team/tokens.ts";
import { addActiveMember, ADDRESS, createTeamContext, OWNER, REVIEWER, SHARED_PASSWORD, type TeamTestContext } from "./team-helpers.ts";

const MINUTE_MS = 60_000;

describe("team login", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
  });
  afterEach(() => ctx.cleanup());

  const logInAs = (email: string | null, password: string, address: string = ADDRESS) => logIn(ctx.deps, { email, password, address });

  async function cookieOf(email: string | null, password: string): Promise<string> {
    const outcome = await logInAs(email, password);
    if (!outcome.ok) throw new Error(`Login failed: ${outcome.reason}`);
    return outcome.cookie;
  }

  it("logs a member in with email and password and records the login", async () => {
    const member = await addActiveMember(ctx.deps, REVIEWER);
    const cookie = await cookieOf(REVIEWER.email, REVIEWER.password);
    expect(cookie).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await actorOf(ctx.deps, cookie)).toMatchObject({ kind: "member", member: { id: member.id, role: "reviewer" } });
    expect((await ctx.store.members.findById(member.id))?.lastLoginAt).toBe(ctx.clock.now().toISOString());
    expect(await ctx.store.sessions.find(cookie)).toBeNull();
    expect(await ctx.store.sessions.find(hashToken(cookie))).toMatchObject({ memberId: member.id });
  });

  it("answers a wrong password, an unknown email and a pending teammate alike", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    await createMember(ctx.deps, { name: "Isaac Pending", email: "isaac@example.org", role: "reviewer" });
    expect(await logInAs(REVIEWER.email, "not the password")).toEqual({ ok: false, reason: "failed" });
    expect(await logInAs("nobody@example.org", REVIEWER.password)).toEqual({ ok: false, reason: "failed" });
    expect(await logInAs("isaac@example.org", "")).toEqual({ ok: false, reason: "failed" });
    expect(await logInAs(REVIEWER.email.toUpperCase(), REVIEWER.password)).toEqual({ ok: false, reason: "failed" });
  });

  it("locks an account after five failures, the right password too, until the window has moved on", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT; attempt += 1) {
      expect(await logInAs(REVIEWER.email, `wrong ${attempt}`, `198.51.100.${attempt}`)).toEqual({ ok: false, reason: "failed" });
    }
    expect(await logInAs(REVIEWER.email, REVIEWER.password, "198.51.100.99")).toEqual({ ok: false, reason: "rate-limited" });
    ctx.clock.advance(LOGIN_WINDOW_MINUTES * MINUTE_MS);
    expect(await logInAs(REVIEWER.email, REVIEWER.password)).toEqual({ ok: false, reason: "rate-limited" });
    ctx.clock.advance(1);
    expect((await logInAs(REVIEWER.email, REVIEWER.password)).ok).toBe(true);
  });

  it("forgets an account's failures after a successful login", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT - 1; attempt += 1) await logInAs(REVIEWER.email, "wrong");
    expect((await logInAs(REVIEWER.email, REVIEWER.password)).ok).toBe(true);
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT - 1; attempt += 1) await logInAs(REVIEWER.email, "wrong");
    expect((await logInAs(REVIEWER.email, REVIEWER.password)).ok).toBe(true);
  });

  it("limits one address guessing across many emails", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ADDRESS; attempt += 1) await logInAs(`guess${attempt}@example.org`, "wrong");
    expect(await logInAs(REVIEWER.email, REVIEWER.password)).toEqual({ ok: false, reason: "rate-limited" });
    expect((await logInAs(REVIEWER.email, REVIEWER.password, "192.0.2.1")).ok).toBe(true);
  });

  it("ends a login at logout, after 24 hours even when used, after an idle hour, and when the member is removed", async () => {
    const owner = await addActiveMember(ctx.deps, OWNER);
    const reviewer = await addActiveMember(ctx.deps, REVIEWER);
    const first = await cookieOf(REVIEWER.email, REVIEWER.password);
    await endSession(ctx.deps, first);
    expect(await actorOf(ctx.deps, first)).toBeNull();

    const second = await cookieOf(REVIEWER.email, REVIEWER.password);
    for (let used = 0; used < SESSION_MS - SESSION_IDLE_MS; used += SESSION_IDLE_MS - 60_000) {
      ctx.clock.advance(SESSION_IDLE_MS - 60_000);
      expect(await actorOf(ctx.deps, second)).not.toBeNull();
    }
    ctx.clock.advance(SESSION_MS);
    expect(await actorOf(ctx.deps, second)).toBeNull();

    const idle = await cookieOf(REVIEWER.email, REVIEWER.password);
    ctx.clock.advance(SESSION_IDLE_MS + 1);
    expect(await actorOf(ctx.deps, idle)).toBeNull();

    const third = await cookieOf(REVIEWER.email, REVIEWER.password);
    await removeMember(ctx.deps, { kind: "member", member: owner }, reviewer.id);
    expect(await actorOf(ctx.deps, third)).toBeNull();
    expect(await actorOf(ctx.deps, "forged")).toBeNull();
    expect(await actorOf(ctx.deps, undefined)).toBeNull();
  });

  it("applies a role change on the next request", async () => {
    const owner = await addActiveMember(ctx.deps, OWNER);
    const reviewer = await addActiveMember(ctx.deps, REVIEWER);
    const cookie = await cookieOf(REVIEWER.email, REVIEWER.password);
    await changeRole(ctx.deps, { kind: "member", member: owner }, reviewer.id, "owner");
    expect(await actorOf(ctx.deps, cookie)).toMatchObject({ kind: "member", member: { role: "owner" } });
  });
});

describe("break-glass login", () => {
  let ctx: TeamTestContext;
  afterEach(() => ctx.cleanup());

  it("logs in with the shared password alone while no owner has a password", async () => {
    ctx = await createTeamContext();
    await createMember(ctx.deps, { ...OWNER, role: "owner" });
    await addActiveMember(ctx.deps, REVIEWER);
    expect(await loginOptions(ctx.deps)).toEqual({ isBreakGlassOpen: true, hasMemberLogins: true });
    const outcome = await logIn(ctx.deps, { email: null, password: SHARED_PASSWORD, address: ADDRESS });
    expect(outcome).toEqual({ ok: true, cookie: breakGlassCookie(SHARED_PASSWORD, ctx.clock.now()) });
    expect(await actorOf(ctx.deps, breakGlassCookie(SHARED_PASSWORD, ctx.clock.now()))).toEqual({ kind: "break-glass" });
    expect(await logIn(ctx.deps, { email: null, password: "wrong", address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
  });

  it("stops working, cookie and password, once an owner has set a password", async () => {
    ctx = await createTeamContext();
    const cookie = breakGlassCookie(SHARED_PASSWORD, ctx.clock.now());
    await addActiveMember(ctx.deps, OWNER);
    expect(await loginOptions(ctx.deps)).toEqual({ isBreakGlassOpen: false, hasMemberLogins: true });
    expect(await actorOf(ctx.deps, cookie)).toBeNull();
    expect(await logIn(ctx.deps, { email: null, password: SHARED_PASSWORD, address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
  });

  it("is closed when REVIEWER_PASSWORD is unset", async () => {
    ctx = await createTeamContext({ breakGlassPassword: undefined });
    expect(await loginOptions(ctx.deps)).toEqual({ isBreakGlassOpen: false, hasMemberLogins: false });
    expect(isBreakGlassCookie(breakGlassCookie(""), undefined)).toBe(false);
    expect(isBreakGlassCookie(breakGlassCookie(SHARED_PASSWORD, new Date(0)), SHARED_PASSWORD)).toBe(false);
    expect(isBreakGlassCookie("a".repeat(64), SHARED_PASSWORD)).toBe(false);
    expect(isBreakGlassPassword("", undefined)).toBe(false);
    expect(await logIn(ctx.deps, { email: null, password: "", address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
  });

  it("counts wrong shared passwords as one account", async () => {
    ctx = await createTeamContext();
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT; attempt += 1) {
      await logIn(ctx.deps, { email: null, password: "wrong", address: `198.51.100.${attempt}` });
    }
    expect(await logIn(ctx.deps, { email: null, password: SHARED_PASSWORD, address: ADDRESS })).toEqual({ ok: false, reason: "rate-limited" });
  });
});
