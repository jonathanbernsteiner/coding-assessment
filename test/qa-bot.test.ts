import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { QA_BOT, reviewerLogins, SHARED_DISPLAY_NAME } from "../e2e/reviewer-logins.ts";
import { setEnvVars, withEnvVars } from "../scripts/env-file.ts";
import { isBotPassword, newBotPassword, setUpBot, tokenOfSetupUrl } from "../scripts/qa-bot.ts";
import { loginOptions } from "../lib/team/break-glass.ts";
import { logIn } from "../lib/team/login.ts";
import { createMember } from "../lib/team/members.ts";
import { ADDRESS, createTeamContext, ORIGIN, type TeamTestContext } from "./team-helpers.ts";

const SHARED = "shared password of twelve";
const BOT_PASSWORD = "bot password of twelve+";

describe("the QA bot teammate", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
  });
  afterEach(() => ctx.cleanup());

  it("is added as a reviewer through a one-time link and logs in with the new password", async () => {
    const member = await setUpBot(ctx.deps, BOT_PASSWORD, ORIGIN);
    expect(member).toMatchObject({ name: QA_BOT.name, email: QA_BOT.email, role: "reviewer" });
    expect(await isBotPassword(ctx.deps, BOT_PASSWORD)).toBe(true);
    expect(await isBotPassword(ctx.deps, "something else entirely")).toBe(false);
    expect(await logIn(ctx.deps, { email: QA_BOT.email, password: BOT_PASSWORD, address: ADDRESS })).toMatchObject({ ok: true });
  });

  it("keeps the shared password working: a reviewer never closes the break-glass login", async () => {
    await setUpBot(ctx.deps, BOT_PASSWORD, ORIGIN);
    expect(await loginOptions(ctx.deps)).toEqual({ isBreakGlassOpen: true, hasMemberLogins: true });
  });

  it("resets an existing bot's password, the old one stops working", async () => {
    await setUpBot(ctx.deps, BOT_PASSWORD, ORIGIN);
    const next = newBotPassword();
    await setUpBot(ctx.deps, next, ORIGIN);
    expect(await isBotPassword(ctx.deps, next)).toBe(true);
    expect(await isBotPassword(ctx.deps, BOT_PASSWORD)).toBe(false);
    expect((await ctx.store.members.list()).filter((member) => member.email === QA_BOT.email)).toHaveLength(1);
  });

  it("refuses to turn an owner with the bot's email into the bot", async () => {
    await createMember(ctx.deps, { name: "Someone", email: QA_BOT.email, role: "owner" });
    await expect(setUpBot(ctx.deps, BOT_PASSWORD, ORIGIN)).rejects.toThrow(/must be a reviewer/);
  });

  it("makes long random passwords and reads the token off a setup link", () => {
    expect(newBotPassword()).toMatch(/^[\w-]{43}$/);
    expect(newBotPassword()).not.toBe(newBotPassword());
    expect(tokenOfSetupUrl(`${ORIGIN}/r/setup/abc_DEF-123`)).toBe("abc_DEF-123");
    expect(() => tokenOfSetupUrl(`${ORIGIN}/`)).toThrow(/no token/);
  });
});

describe("the .env writer", () => {
  it("replaces a variable in place and appends new ones under a comment, leaving the rest as it was", () => {
    const text = "# head\nA=1\nQA_BOT_PASSWORD=\"old\"\n\nB=2\n";
    const next = withEnvVars(text, { QA_BOT_PASSWORD: "new-value_1", QA_BOT_EMAIL: "qa-bot@example.org" }, "QA bot");
    expect(next).toBe("# head\nA=1\nQA_BOT_PASSWORD=new-value_1\n\nB=2\n\n# QA bot\nQA_BOT_EMAIL=qa-bot@example.org\n");
    expect(withEnvVars(next, { QA_BOT_EMAIL: "qa-bot@example.org" }, "QA bot")).toBe(next);
  });

  it("refuses values that would need quoting and names that are not env names", () => {
    expect(() => withEnvVars("", { A: "has space" }, "c")).toThrow(/unsafe/);
    expect(() => withEnvVars("", { "bad-name": "x" }, "c")).toThrow(/Not an env variable name/);
  });

  it("writes a missing file and updates an existing one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "env-file-"));
    try {
      const path = join(dir, ".env.local");
      await setEnvVars(path, { X: "1" }, "first");
      expect(await readFile(path, "utf8")).toBe("# first\nX=1\n");
      await writeFile(path, "X=1\nY=2\n");
      await setEnvVars(path, { Y: "3" }, "second");
      expect(await readFile(path, "utf8")).toBe("X=1\nY=3\n");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("reviewer logins for the automated runs", () => {
  it("tries the QA bot first and the shared password after it", () => {
    const logins = reviewerLogins({ QA_BOT_EMAIL: QA_BOT.email, QA_BOT_PASSWORD: BOT_PASSWORD, REVIEWER_PASSWORD: SHARED });
    expect(logins.map((login) => [login.email, login.label, login.displayName])).toEqual([
      [QA_BOT.email, `QA bot ${QA_BOT.email}`, QA_BOT.name],
      [null, "shared password", SHARED_DISPLAY_NAME],
    ]);
  });

  it("falls back to the shared password alone and treats empty values as unset", () => {
    expect(reviewerLogins({ QA_BOT_EMAIL: "", QA_BOT_PASSWORD: "", REVIEWER_PASSWORD: SHARED }).map((login) => login.email)).toEqual([null]);
    expect(reviewerLogins({ QA_BOT_EMAIL: QA_BOT.email, QA_BOT_PASSWORD: BOT_PASSWORD }).map((login) => login.email)).toEqual([QA_BOT.email]);
  });

  it("refuses half a bot login, a short password and no login at all", () => {
    expect(() => reviewerLogins({ QA_BOT_EMAIL: QA_BOT.email, REVIEWER_PASSWORD: SHARED })).toThrow(/both/);
    expect(() => reviewerLogins({ QA_BOT_EMAIL: QA_BOT.email, QA_BOT_PASSWORD: "short" })).toThrow(/QA_BOT_PASSWORD/);
    expect(() => reviewerLogins({})).toThrow(/No reviewer login/);
  });
});
