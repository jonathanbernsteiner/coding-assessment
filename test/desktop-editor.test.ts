/** A desktop editor connects: its key is authorized in the workspace and the first connect starts the clock. */
import { afterEach, describe, expect, it } from "vitest";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { bootWorkspace, connectDesktopEditor, enterWorkspace, submitAssessment, USER_MESSAGES, UserFacingError } from "../lib/services/index.ts";
import { isEd25519PublicKey, registerKeyBodySchema } from "../lib/ssh/public-key.ts";
import { generateSshKeyPair } from "../cli/src/keys.ts";
import { repoDirOf } from "../workspace/config.ts";
import { WorkspaceGoneError } from "../lib/workspace-gateway.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { createTestContext, fakeSsh, START, type TestContext, TIME_LIMIT_MS } from "./helpers.ts";

let ctx: TestContext;
afterEach(() => ctx.cleanup());

const KEY = generateSshKeyPair("test").publicKey;

describe("connecting a desktop editor", () => {
  it("authorizes the key, starts the clock and answers with what the client writes", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(3 * MINUTE_MS);
    const connection = await connectDesktopEditor(ctx.deps, invite.token, KEY);

    expect(ctx.fake.authorized).toEqual([{ sandboxId: "sbx-1", publicKey: KEY }]);
    expect(connection).toEqual({
      user: "ubuntu",
      remoteDir: repoDirOf("library-loans"),
      readmePath: "/vercel/sandbox/library-loans/README.md",
      ...fakeSsh("sbx-1"),
      endsAt: new Date(START.getTime() + 3 * MINUTE_MS + TIME_LIMIT_MS).toISOString(),
    });
  });

  it("keeps the clock of an earlier browser open on a later connect", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await enterWorkspace(ctx.deps, invite.token);
    ctx.clock.advance(12 * MINUTE_MS);
    const connection = await connectDesktopEditor(ctx.deps, invite.token, KEY);

    expect(connection.endsAt).toBe(new Date(START.getTime() + TIME_LIMIT_MS).toISOString());
  });

  it("refuses with a message the candidate can act on", async () => {
    ctx = await createTestContext({ hasSsh: false });
    const notBooted = await ctx.newInvite();
    const noSsh = await ctx.newInvite();
    await bootWorkspace(ctx.deps, noSsh.token);
    const message = (token: string) => connectDesktopEditor(ctx.deps, token, KEY).catch((error: unknown) => error);

    expect(await message(notBooted.token)).toEqual(new UserFacingError(USER_MESSAGES.workspaceNotRunning));
    expect(await message(noSsh.token)).toEqual(new UserFacingError(USER_MESSAGES.noDesktopAccess));
    expect(await message("f".repeat(64))).toEqual(new UserFacingError(USER_MESSAGES.invalidLink));
    expect(ctx.fake.authorized).toEqual([]);
  });

  it("refuses after the submit and when the sandbox is gone, without starting the clock", async () => {
    ctx = await createTestContext({ authorizeFailures: [new WorkspaceGoneError("stopped")] });
    const gone = await ctx.newInvite();
    const submitted = await ctx.newInvite();
    await bootWorkspace(ctx.deps, gone.token);
    await bootWorkspace(ctx.deps, submitted.token);
    await submitAssessment(ctx.deps, submitted.token, "candidate");

    await expect(connectDesktopEditor(ctx.deps, gone.token, KEY)).rejects.toThrow(USER_MESSAGES.workspaceNotRunning);
    await expect(connectDesktopEditor(ctx.deps, submitted.token, KEY)).rejects.toThrow(USER_MESSAGES.workspaceNotRunning);
    expect((await ctx.deps.invites.findByToken(gone.token))?.state).toMatchObject({ status: "active", startedAt: null });
  });
});

describe("the public key a client may register", () => {
  it("accepts the client's own keys", () => {
    expect(isEd25519PublicKey(KEY)).toBe(true);
    expect(registerKeyBodySchema.safeParse({ publicKey: `  ${KEY}\n` }).success).toBe(true);
  });

  it("rejects options, comments, other key types and broken blobs", () => {
    const blob = KEY.split(" ")[1] ?? "";
    for (const line of [
      `command="sh" ${KEY}`,
      `${KEY} me@laptop`,
      `ssh-rsa ${blob}`,
      `ssh-ed25519 ${blob.slice(0, -4)}`,
      `ssh-ed25519 ${blob}\nssh-ed25519 ${blob}`,
      "ssh-ed25519 AAAA$(reboot)",
      "",
    ]) {
      expect(isEd25519PublicKey(line), line).toBe(false);
    }
    expect(registerKeyBodySchema.safeParse({ publicKey: "x".repeat(500) }).success).toBe(false);
  });
});

describe("Setup › Desktop editors off", () => {
  it("refuses a desktop connect for that assessment before any key is authorized, and the clock stays unstarted", async () => {
    ctx = await createTestContext();
    const current = await ctx.deps.challenges.get("library-loans");
    await ctx.deps.challenges.save({ ...current, desktopEditors: false, version: current.version + 1 }, current.version);
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await expect(connectDesktopEditor(ctx.deps, invite.token, KEY)).rejects.toThrow(USER_MESSAGES.browserOnly);
    expect(ctx.fake.authorized).toEqual([]);
    const stored = await ctx.deps.invites.findByToken(invite.token);
    expect(stored?.state.status === "active" ? stored.state.startedAt : "not active").toBeNull();
  });

  it("applies to invites made after the switch only: a candidate invited before keeps the desktop editors", async () => {
    ctx = await createTestContext();
    const before = await ctx.newInvite();
    const current = await ctx.deps.challenges.get("library-loans");
    await ctx.deps.challenges.save({ ...current, desktopEditors: false, version: current.version + 1 }, current.version);
    await bootWorkspace(ctx.deps, before.token);
    await expect(connectDesktopEditor(ctx.deps, before.token, KEY)).resolves.toMatchObject({ user: "ubuntu" });
    const after = await createInvite(ctx.deps, { name: "Grace Hopper", email: "grace@example.com" });
    expect(after.desktopEditors).toBe(false);
  });
});
