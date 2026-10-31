/** The login, logout, setup and Team server actions, with the cookie jar and request headers faked. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logInAction, logOutAction } from "../app/r/login/actions.ts";
import { setPasswordAction } from "../app/r/setup/[token]/actions.ts";
import { inviteMemberAction, changeRoleAction, passwordLinkAction, removeMemberAction } from "../app/r/settings/team/actions.ts";
import { REVIEWER_COOKIE } from "../lib/server/reviewer-auth.ts";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { isBreakGlassCookie } from "../lib/team/break-glass.ts";
import { issueLink } from "../lib/team/setup-links.ts";
import { createMember } from "../lib/team/members.ts";
import { MAX_FAILURES_PER_ACCOUNT, SETUP_LINK_HOURS } from "../lib/team/policy.ts";
import type { TeamMember } from "../lib/team/schema.ts";
import { actorOf } from "../lib/team/session.ts";
import { START } from "./helpers.ts";
import { addActiveMember, createTeamContext, ORIGIN, OWNER, REVIEWER, SHARED_PASSWORD, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const request = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  options: new Map<string, unknown>(),
  address: "203.0.113.7",
}));
const Redirected = vi.hoisted(() => class Redirected extends Error {});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (request.cookies.has(name) ? { value: request.cookies.get(name) } : undefined),
    set: (name: string, value: string, options: unknown) => {
      request.cookies.set(name, value);
      request.options.set(name, options);
    },
    delete: (options: { readonly name: string }) => request.cookies.delete(options.name),
  }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https", "x-forwarded-for": `${request.address}, 10.0.0.1` }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
// The app's deps hash at OWASP's cost (128 MiB, test/team-password.test.ts checks it once); here a small one, so the suite never waits on memory.
vi.mock("../lib/team/password.ts", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/team/password.ts")>()), DEFAULT_SCRYPT_PARAMS: { cost: 2 ** 10, blockSize: 8, parallelization: 1 } }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirected(url);
  },
}));

const isAnswer = (value: unknown): value is { readonly redirectTo: string } => typeof value === "object" && value !== null && typeof (value as { redirectTo?: unknown }).redirectTo === "string";

/** Where the action sent the browser: a redirect, or the login's answered `redirectTo` (the form navigates); fails otherwise. */
async function redirectOf(run: Promise<unknown>): Promise<string> {
  const outcome = await run.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  if ("error" in outcome && outcome.error instanceof Redirected) return outcome.error.message;
  if ("value" in outcome && isAnswer(outcome.value)) return outcome.value.redirectTo;
  throw new Error(`Expected a redirect, got ${JSON.stringify(outcome)}`);
}

const loginForm = (email: string, password: string, next = "/r/submissions") => {
  const data = new FormData();
  data.set("email", email);
  data.set("password", password);
  data.set("next", next);
  return data;
};

const passwordForm = (password: string, confirm = password) => {
  const data = new FormData();
  data.set("password", password);
  data.set("confirm", confirm);
  return data;
};

const NONE = { error: null };
const HOUR_MS = 3_600_000;

describe("team actions", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    // Links leave the app on its own address only (lib/server/request-origin.ts): the test host is this app.
    vi.stubEnv("APP_BASE_URL", "https://coding-assessment.example.test");
    vi.stubEnv("REVIEWER_PASSWORD", SHARED_PASSWORD);
    vi.stubEnv("STORAGE_BACKEND", "local");
    // The actions read the real clock; pin it to the test clock's start so links and logins line up.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    request.cookies.clear();
    request.options.clear();
    owner = await addActiveMember(ctx.deps, OWNER);
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  const cookie = () => request.cookies.get(REVIEWER_COOKIE);

  async function logInAs(member: { readonly email: string; readonly password: string }): Promise<void> {
    expect(await redirectOf(logInAction(NONE, loginForm(member.email, member.password)))).toBe("/r/submissions");
  }

  describe("login", () => {
    it("sets an httpOnly cookie for /r and sends the member on", async () => {
      await logInAs({ email: ` ${REVIEWER.email.toUpperCase()} `, password: REVIEWER.password });
      expect(await actorOf(ctx.deps, cookie())).toMatchObject({ kind: "member", member: { id: reviewer.id } });
      expect(request.options.get(REVIEWER_COOKIE)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/r", maxAge: 24 * 3_600 });
    });

    it("says the same for a wrong password and an unknown email, and sets no cookie", async () => {
      expect(await logInAction(NONE, loginForm(REVIEWER.email, "wrong password"))).toEqual({ error: TEAM_MESSAGES.loginFailed });
      expect(await logInAction(NONE, loginForm("nobody@example.org", REVIEWER.password))).toEqual({ error: TEAM_MESSAGES.loginFailed });
      expect(await logInAction(NONE, loginForm(REVIEWER.email, ""))).toEqual({ error: TEAM_MESSAGES.loginEmptyPassword });
      expect(cookie()).toBeUndefined();
    });

    it("rate limits by account, whatever the address", async () => {
      for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT; attempt += 1) {
        request.address = `198.51.100.${attempt}`;
        await logInAction(NONE, loginForm(REVIEWER.email, "wrong password"));
      }
      request.address = "192.0.2.50";
      expect(await logInAction(NONE, loginForm(REVIEWER.email, REVIEWER.password))).toEqual({ error: TEAM_MESSAGES.rateLimited });
      expect(cookie()).toBeUndefined();
    });

    it("never sends anyone off the reviewer pages, and lands on Submissions instead of the /r redirect", async () => {
      expect(await redirectOf(logInAction(NONE, loginForm(OWNER.email, OWNER.password, "https://evil.example/r")))).toBe("/r/dashboard");
      expect(await redirectOf(logInAction(NONE, loginForm(OWNER.email, OWNER.password, "/r")))).toBe("/r/dashboard");
    });

    it("refuses the shared password once an owner has one: the email is then asked for", async () => {
      expect(await logInAction(NONE, loginForm("", SHARED_PASSWORD))).toEqual({ error: TEAM_MESSAGES.loginEmptyEmail });
    });

    it("asks for the email first when both fields are empty", async () => {
      expect(await logInAction(NONE, loginForm("", ""))).toEqual({ error: TEAM_MESSAGES.loginEmptyEmail });
    });

    it("logs out: the login ends and the cookie goes", async () => {
      await logInAs(REVIEWER);
      const before = cookie();
      expect(await redirectOf(logOutAction())).toBe("/r/login");
      expect(cookie()).toBeUndefined();
      expect(await actorOf(ctx.deps, before)).toBeNull();
    });
  });

  describe("setup link", () => {
    async function linkFor(email: string): Promise<string> {
      const member = await createMember(ctx.deps, { name: "Isaac", email, role: "reviewer" });
      return tokenOfLink((await issueLink(ctx.deps, member, "setup", ORIGIN)).url);
    }

    it("checks the password, then sets it and logs the teammate in, once", async () => {
      const token = await linkFor("isaac@example.org");
      expect(await setPasswordAction(token, NONE, passwordForm("short"))).toEqual({ error: "Use at least 12 characters." });
      expect(await setPasswordAction(token, NONE, passwordForm("a long passphrase", "a long passphrasf"))).toEqual({ error: "The two passwords are not the same." });
      expect(await redirectOf(setPasswordAction(token, NONE, passwordForm("isaac's own passphrase")))).toBe("/r/dashboard");
      expect(await actorOf(ctx.deps, cookie())).toMatchObject({ kind: "member", member: { email: "isaac@example.org" } });
      expect(await setPasswordAction(token, NONE, passwordForm("a takeover passphrase"))).toEqual({ error: TEAM_MESSAGES.linkInvalid });
    });

    it("refuses an expired link", async () => {
      const token = await linkFor("isaac@example.org");
      vi.setSystemTime(new Date(START.getTime() + SETUP_LINK_HOURS * HOUR_MS));
      expect(await setPasswordAction(token, NONE, passwordForm("isaac's own passphrase"))).toEqual({ error: TEAM_MESSAGES.linkInvalid });
    });
  });

  describe("Team page", () => {
    it("refuses everything without a login", async () => {
      expect(await inviteMemberAction({ name: "Max", email: "max2@example.org", role: "reviewer" })).toEqual({ ok: false, message: TEAM_MESSAGES.loggedOut });
      request.cookies.set(REVIEWER_COOKIE, "forged");
      expect(await removeMemberAction(reviewer.id)).toEqual({ ok: false, message: TEAM_MESSAGES.loggedOut });
    });

    it("refuses a reviewer every change", async () => {
      await logInAs(REVIEWER);
      expect(await inviteMemberAction({ name: "Max", email: "max2@example.org", role: "reviewer" })).toEqual({ ok: false, message: TEAM_MESSAGES.ownersOnly });
      expect(await changeRoleAction(owner.id, "reviewer")).toEqual({ ok: false, message: TEAM_MESSAGES.ownersOnly });
      expect(await passwordLinkAction(owner.id)).toEqual({ ok: false, message: TEAM_MESSAGES.ownersOnly });
      expect(await removeMemberAction(owner.id)).toEqual({ ok: false, message: TEAM_MESSAGES.ownersOnly });
    });

    it("lets an owner add a teammate and hands back the link on this app's address", async () => {
      await logInAs(OWNER);
      expect(await inviteMemberAction({ name: " ", email: "max2@example.org", role: "reviewer" })).toEqual({ ok: false, message: "Enter the teammate's name." });
      expect(await inviteMemberAction({ name: "Max", email: "max2", role: "reviewer" })).toEqual({ ok: false, message: "Enter a valid email address." });
      expect(await inviteMemberAction({ name: "Max", email: "max2@example.org", role: "admin" })).toEqual({ ok: false, message: "Choose Owner or Reviewer." });
      const added = await inviteMemberAction({ name: "Max Mustermann", email: "Max2@Example.org", role: "reviewer" });
      expect(added).toMatchObject({ ok: true, name: "Max Mustermann", purpose: "setup", delivery: { method: "copy" } });
      expect(added.ok && added.delivery.method === "copy" && added.delivery.url).toMatch(/^https:\/\/coding-assessment\.example\.test\/r\/setup\/[A-Za-z0-9_-]{43}$/);
      expect(await inviteMemberAction({ name: "Max again", email: "max2@example.org", role: "owner" })).toEqual({ ok: false, message: TEAM_MESSAGES.duplicate("max2@example.org") });
    });

    it("lets an owner change roles, reset and remove others, never themselves", async () => {
      await logInAs(OWNER);
      expect(await changeRoleAction(owner.id, "reviewer")).toEqual({ ok: false, message: TEAM_MESSAGES.notYourself });
      expect(await removeMemberAction(owner.id)).toEqual({ ok: false, message: TEAM_MESSAGES.notYourself });
      expect(await changeRoleAction(reviewer.id, "owner")).toEqual({ ok: true, message: `${REVIEWER.name} is now Owner.` });
      expect(await passwordLinkAction(reviewer.id)).toMatchObject({ ok: true, purpose: "reset" });
      expect(await removeMemberAction(reviewer.id)).toEqual({ ok: true, message: `${REVIEWER.name} was removed.` });
      expect(await removeMemberAction(reviewer.id)).toEqual({ ok: false, message: TEAM_MESSAGES.notFound });
      expect(await removeMemberAction("not an id")).toEqual({ ok: false, message: TEAM_MESSAGES.notFound });
    });
  });
});

describe("break-glass through the actions", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    // Links leave the app on its own address only (lib/server/request-origin.ts): the test host is this app.
    vi.stubEnv("APP_BASE_URL", "https://coding-assessment.example.test");
    vi.stubEnv("REVIEWER_PASSWORD", SHARED_PASSWORD);
    vi.stubEnv("STORAGE_BACKEND", "local");
    request.cookies.clear();
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  it("logs in with the shared password and an empty email, and may add the first owner", async () => {
    expect(await redirectOf(logInAction(NONE, loginForm("", SHARED_PASSWORD)))).toBe("/r/submissions");
    expect(isBreakGlassCookie(request.cookies.get(REVIEWER_COOKIE) ?? "", SHARED_PASSWORD)).toBe(true);
    const added = await inviteMemberAction({ name: OWNER.name, email: OWNER.email, role: "owner" });
    expect(added).toMatchObject({ ok: true, purpose: "setup" });
  });
});
