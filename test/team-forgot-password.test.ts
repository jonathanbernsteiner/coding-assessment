import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type ResetDelivery, requestPasswordReset, SELF_RESET_LINK_MS } from "../lib/team/forgot-password.ts";
import { logIn } from "../lib/team/login.ts";
import { createMember } from "../lib/team/members.ts";
import { MAX_RESET_REQUESTS_PER_ADDRESS, MAX_RESET_REQUESTS_PER_EMAIL } from "../lib/team/policy.ts";
import type { TeamMember } from "../lib/team/schema.ts";
import { actorOf } from "../lib/team/session.ts";
import { completeSetup, type IssuedLink, openLink } from "../lib/team/setup-links.ts";
import { ADDRESS, addActiveMember, createTeamContext, ORIGIN, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

interface Sent {
  readonly member: TeamMember;
  readonly link: IssuedLink;
}

describe("forgot password", () => {
  let ctx: TeamTestContext;
  let sent: Sent[];
  let deferred: (() => Promise<void>)[];
  beforeEach(async () => {
    ctx = await createTeamContext();
    sent = [];
    deferred = [];
  });
  afterEach(() => ctx.cleanup());

  const delivery = (isMailReady = true): ResetDelivery => ({
    isMailReady,
    origin: ORIGIN,
    send: async (member, link) => {
      sent.push({ member, link });
    },
    defer: (work) => {
      deferred.push(work);
    },
  });
  const ask = (email: string, address = ADDRESS, isMailReady = true) => requestPasswordReset(ctx.deps, { email, address }, delivery(isMailReady));
  const runDeferred = async () => {
    for (const work of deferred.splice(0)) await work();
  };

  it("answers the same for a teammate, a stranger and an invited teammate, and only emails the teammate, after the answer", async () => {
    const member = await addActiveMember(ctx.deps, REVIEWER);
    await createMember(ctx.deps, { name: "Ivy Invited", email: "ivy@example.org", role: "reviewer" });
    expect([await ask(REVIEWER.email), await ask("nobody@example.org", "198.51.100.1"), await ask("ivy@example.org", "198.51.100.2")]).toEqual(["sent", "sent", "sent"]);
    expect(sent).toHaveLength(0);
    await runDeferred();
    expect(sent.map(({ member: to }) => to.id)).toEqual([member.id]);
    const link = sent[0]?.link;
    expect(link?.purpose).toBe("reset");
    expect(new Date(link?.expiresAt ?? 0).getTime() - ctx.clock.now().getTime()).toBe(SELF_RESET_LINK_MS);
  });

  it("does nothing with email off, and says so the same way for everyone", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    expect(await ask(REVIEWER.email, ADDRESS, false)).toBe("mail-off");
    expect(await ask("nobody@example.org", ADDRESS, false)).toBe("mail-off");
    expect(deferred).toHaveLength(0);
  });

  it("allows three requests per email and ten per address in fifteen minutes", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    for (let i = 0; i < MAX_RESET_REQUESTS_PER_EMAIL; i += 1) expect(await ask(REVIEWER.email, `198.51.100.${i}`)).toBe("sent");
    expect(await ask(REVIEWER.email, "198.51.100.200")).toBe("rate-limited");
    for (let i = 0; i < MAX_RESET_REQUESTS_PER_ADDRESS; i += 1) expect(await ask(`person${i}@example.org`, "192.0.2.9")).toBe("sent");
    expect(await ask("one-more@example.org", "192.0.2.9")).toBe("rate-limited");
    expect(await ask("one-more@example.org", "192.0.2.10")).toBe("sent");
    ctx.clock.advance(15 * 60_000 + 1);
    expect(await ask(REVIEWER.email, "198.51.100.200")).toBe("sent");
  });

  it("never counts as a failed login, nor a failed login as a request", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    for (let i = 0; i < MAX_RESET_REQUESTS_PER_EMAIL; i += 1) await ask(REVIEWER.email);
    expect((await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).ok).toBe(true);
  });

  it("ends every login of the teammate once the link is used, and the link only works once", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    const before = await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS });
    await ask(REVIEWER.email);
    await runDeferred();
    const token = tokenOfLink(sent[0]?.link.url ?? "");
    expect(await openLink(ctx.deps, token)).not.toBeNull();
    const done = await completeSetup(ctx.deps, token, "a fresh passphrase of mine");
    expect(done?.login.kind).toBe("session");
    expect(await actorOf(ctx.deps, before.ok ? before.cookie : undefined)).toBeNull();
    expect(await completeSetup(ctx.deps, token, "another fresh passphrase")).toBeNull();
    expect(await logIn(ctx.deps, { email: REVIEWER.email, password: REVIEWER.password, address: ADDRESS })).toEqual({ ok: false, reason: "failed" });
  });

  it("stops working after two hours", async () => {
    await addActiveMember(ctx.deps, REVIEWER);
    await ask(REVIEWER.email);
    await runDeferred();
    ctx.clock.advance(SELF_RESET_LINK_MS);
    expect(await openLink(ctx.deps, tokenOfLink(sent[0]?.link.url ?? ""))).toBeNull();
  });
});
