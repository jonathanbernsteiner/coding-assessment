import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ownerSetupLink } from "../lib/team/bootstrap.ts";
import { logIn } from "../lib/team/login.ts";
import { createMember } from "../lib/team/members.ts";
import { SETUP_LINK_HOURS } from "../lib/team/policy.ts";
import { actorOf } from "../lib/team/session.ts";
import { completeSetup, issueLink, openLink } from "../lib/team/setup-links.ts";
import { addActiveMember, ADDRESS, createTeamContext, ORIGIN, OWNER, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const HOUR_MS = 3_600_000;
const NEW_PASSWORD = "a brand new passphrase";

describe("setup links", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
  });
  afterEach(() => ctx.cleanup());

  async function pendingMemberWithLink() {
    const member = await createMember(ctx.deps, { name: "Casey New", email: "casey@example.org", role: "reviewer" });
    const link = await issueLink(ctx.deps, member, "setup", ORIGIN);
    return { member, link, token: tokenOfLink(link.url) };
  }

  it("points at the setup page with a random token that is stored only hashed", async () => {
    const { member, link, token } = await pendingMemberWithLink();
    expect(link.url).toMatch(/^https:\/\/coding-assessment\.example\.test\/r\/setup\/[A-Za-z0-9_-]{43}$/);
    expect(link.expiresAt).toBe(new Date(ctx.clock.now().getTime() + SETUP_LINK_HOURS * HOUR_MS).toISOString());
    expect(await ctx.store.links.find(token)).toBeNull();
    expect(await openLink(ctx.deps, token)).toMatchObject({ member: { id: member.id }, purpose: "setup" });
  });

  it("sets the password, logs the teammate in, and works only once", async () => {
    const { member, token } = await pendingMemberWithLink();
    const done = await completeSetup(ctx.deps, token, NEW_PASSWORD);
    expect(done?.member).toMatchObject({ id: member.id, lastLoginAt: ctx.clock.now().toISOString() });
    expect(await actorOf(ctx.deps, done?.login.kind === "session" ? done.login.cookie : undefined)).toMatchObject({ kind: "member", member: { id: member.id } });
    expect((await logIn(ctx.deps, { email: "casey@example.org", password: NEW_PASSWORD, address: ADDRESS })).ok).toBe(true);

    expect(await openLink(ctx.deps, token)).toBeNull();
    expect(await completeSetup(ctx.deps, token, "someone else's passphrase")).toBeNull();
    expect((await logIn(ctx.deps, { email: "casey@example.org", password: NEW_PASSWORD, address: ADDRESS })).ok).toBe(true);
  });

  it("lets only one of two concurrent uses through", async () => {
    const { token } = await pendingMemberWithLink();
    const results = await Promise.all([completeSetup(ctx.deps, token, NEW_PASSWORD), completeSetup(ctx.deps, token, "the other tab's passphrase")]);
    expect(results.filter((result) => result !== null)).toHaveLength(1);
  });

  it("expires after 48 hours", async () => {
    const { token } = await pendingMemberWithLink();
    ctx.clock.advance(SETUP_LINK_HOURS * HOUR_MS - 1);
    expect(await openLink(ctx.deps, token)).not.toBeNull();
    ctx.clock.advance(1);
    expect(await openLink(ctx.deps, token)).toBeNull();
    expect(await completeSetup(ctx.deps, token, NEW_PASSWORD)).toBeNull();
  });

  it("works only in its newest version", async () => {
    const { member, token: older } = await pendingMemberWithLink();
    const newer = tokenOfLink((await issueLink(ctx.deps, member, "setup", ORIGIN)).url);
    expect(await openLink(ctx.deps, older)).toBeNull();
    expect(await completeSetup(ctx.deps, newer, NEW_PASSWORD)).not.toBeNull();
  });

  it("refuses malformed and unknown tokens", async () => {
    expect(await openLink(ctx.deps, "../../etc")).toBeNull();
    expect(await openLink(ctx.deps, "A".repeat(43))).toBeNull();
    expect(await completeSetup(ctx.deps, "A".repeat(43), NEW_PASSWORD)).toBeNull();
  });

  it("on a reset keeps the old password until the link is used, then ends every other login", async () => {
    const member = await addActiveMember(ctx.deps, REVIEWER);
    const before = await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS });
    const token = tokenOfLink((await issueLink(ctx.deps, member, "reset", ORIGIN)).url);
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
    expect(await openLink(ctx.deps, token)).toMatchObject({ purpose: "reset" });

    await completeSetup(ctx.deps, token, NEW_PASSWORD);
    expect(await actorOf(ctx.deps, before.ok ? before.cookie : undefined)).toBeNull();
    expect(await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: NEW_PASSWORD, address: ADDRESS })).ok).toBe(true);
  });

  it("stops working when the teammate is removed", async () => {
    const { member, token } = await pendingMemberWithLink();
    await ctx.store.members.remove(member.id);
    expect(await openLink(ctx.deps, token)).toBeNull();
    expect(await completeSetup(ctx.deps, token, NEW_PASSWORD)).toBeNull();
  });
});

describe("pnpm team:setup-owner", () => {
  let ctx: TeamTestContext;
  beforeEach(async () => {
    ctx = await createTeamContext();
  });
  afterEach(() => ctx.cleanup());

  it("adds the first owner without a password and gives a setup link; a rerun replaces it", async () => {
    const first = await ownerSetupLink(ctx.deps, { name: OWNER.name, email: OWNER.email }, ORIGIN);
    expect(first).toMatchObject({ change: "added", member: { email: OWNER.email, role: "owner", passwordHash: null }, link: { purpose: "setup" } });
    const second = await ownerSetupLink(ctx.deps, { name: OWNER.name, email: OWNER.email }, ORIGIN);
    expect(second.change).toBe("none");
    expect(await openLink(ctx.deps, tokenOfLink(first.link.url))).toBeNull();
    expect(await completeSetup(ctx.deps, tokenOfLink(second.link.url), NEW_PASSWORD)).toMatchObject({ member: { role: "owner" } });
    expect(await ctx.store.members.list()).toHaveLength(1);
  });

  it("makes an existing reviewer owner, and gives an owner with a password a reset link", async () => {
    await addActiveMember(ctx.deps, { ...REVIEWER, email: OWNER.email });
    const promoted = await ownerSetupLink(ctx.deps, { name: OWNER.name, email: OWNER.email }, ORIGIN);
    expect(promoted).toMatchObject({ change: "promoted", member: { role: "owner" }, link: { purpose: "reset" } });
    expect((await ctx.store.members.findByEmail(OWNER.email))?.role).toBe("owner");
  });
});
