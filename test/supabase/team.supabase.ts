/** The team store against real tables: unique emails, cascades, single-use links, and the flows on top. */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { TeamDeps } from "../../lib/team/deps.ts";
import { logIn } from "../../lib/team/login.ts";
import { createMember } from "../../lib/team/members.ts";
import type { StoredLink, TeamMember } from "../../lib/team/schema.ts";
import { actorOf } from "../../lib/team/session.ts";
import { completeSetup, issueLink } from "../../lib/team/setup-links.ts";
import { MemberExistsError } from "../../lib/team/store.ts";
import { hashToken, newSecretToken } from "../../lib/team/tokens.ts";
import { createClock, START } from "../helpers.ts";
import { FAST_SCRYPT, ORIGIN, tokenOfLink } from "../team-helpers.ts";
import { testTeamStore } from "./context.ts";

const PARALLEL = 6;
const HOUR_MS = 3_600_000;

const uniqueEmail = (label: string) => `${label}-${randomUUID().slice(0, 8)}@example.com`;

function member(overrides: Partial<TeamMember> = {}): TeamMember {
  return { id: randomUUID(), email: uniqueEmail("member"), name: "Test Member", role: "reviewer", passwordHash: null, createdAt: START.toISOString(), lastLoginAt: null, ...overrides };
}

function link(memberId: string, overrides: Partial<StoredLink> = {}): StoredLink {
  return { tokenHash: hashToken(newSecretToken()), memberId, purpose: "setup", createdAt: START.toISOString(), expiresAt: new Date(START.getTime() + HOUR_MS).toISOString(), usedAt: null, ...overrides };
}

function teamDeps(): TeamDeps & { readonly clock: ReturnType<typeof createClock> } {
  const clock = createClock();
  return { store: testTeamStore(), now: clock.now, breakGlassPassword: undefined, passwordParams: FAST_SCRYPT, clock };
}

describe("Supabase team store", () => {
  it("round trips a member and refuses a second one with the same email", async () => {
    const { members } = testTeamStore();
    const added = member();
    await members.insert(added);
    expect(await members.findById(added.id)).toEqual(added);
    expect(await members.findByEmail(added.email)).toEqual(added);
    await expect(members.insert(member({ email: added.email }))).rejects.toBeInstanceOf(MemberExistsError);
    expect(await members.update(added.id, { role: "owner", lastLoginAt: START.toISOString() })).toBe(true);
    expect(await members.findById(added.id)).toMatchObject({ role: "owner", lastLoginAt: START.toISOString() });
    expect(await members.update(randomUUID(), { role: "owner" })).toBe(false);
    expect((await members.list()).some(({ id }) => id === added.id)).toBe(true);
  });

  it("removes a member's logins and links with them", async () => {
    const store = testTeamStore();
    const added = member();
    await store.members.insert(added);
    const tokenHash = hashToken(newSecretToken());
    await store.sessions.insert({ tokenHash, memberId: added.id, createdAt: START.toISOString(), expiresAt: new Date(START.getTime() + HOUR_MS).toISOString() });
    const stored = link(added.id);
    await store.links.replace(stored);
    expect(await store.members.remove(added.id)).toBe(true);
    expect(await store.sessions.find(tokenHash)).toBeNull();
    expect(await store.links.find(stored.tokenHash)).toBeNull();
    expect(await store.members.remove(added.id)).toBe(false);
  });

  it("reads a session with its member and whether their two-factor is on, in one go", async () => {
    const store = testTeamStore();
    const added = member();
    await store.members.insert(added);
    const tokenHash = hashToken(newSecretToken());
    await store.sessions.insert({ tokenHash, memberId: added.id, createdAt: START.toISOString(), expiresAt: new Date(START.getTime() + HOUR_MS).toISOString() });
    const read = () => store.sessions.findWithMember?.(tokenHash);
    expect(await read()).toMatchObject({ member: added, hasTwoFactor: false });
    expect(await store.twoFactor.begin({ memberId: added.id, sealedSecret: "v1.iv.tag.data", enabledAt: null, lastStep: null, createdAt: START.toISOString() })).toBe(true);
    expect((await read())?.hasTwoFactor).toBe(false);
    expect(await store.twoFactor.enable(added.id, START, [])).toBe(true);
    expect((await read())?.hasTwoFactor).toBe(true);
    expect(await store.sessions.findWithMember?.(hashToken(newSecretToken()))).toBeNull();
    await store.members.remove(added.id);
  });

  it("lets exactly one of several concurrent uses of a link through, and none once expired", async () => {
    const store = testTeamStore();
    const added = member();
    await store.members.insert(added);
    const stored = link(added.id);
    await store.links.replace(stored);
    const uses = await Promise.all(Array.from({ length: PARALLEL }, () => store.links.consume(stored.tokenHash, START)));
    expect(uses.filter((use) => use !== null)).toHaveLength(1);
    const expired = link(added.id);
    await store.links.replace(expired);
    expect(await store.links.consume(expired.tokenHash, new Date(expired.expiresAt))).toBeNull();
  });

  it("keeps only the newest unused link of a member", async () => {
    const store = testTeamStore();
    const added = member();
    await store.members.insert(added);
    const older = link(added.id);
    const newer = link(added.id);
    await store.links.replace(older);
    await store.links.replace(newer);
    expect(await store.links.find(older.tokenHash)).toBeNull();
    expect(await store.links.find(newer.tokenHash)).toMatchObject({ memberId: added.id, usedAt: null });
  });

  it("counts failed logins in a window and forgets them", async () => {
    const { attempts } = testTeamStore();
    const key = hashToken(newSecretToken());
    await attempts.record(key, START);
    await attempts.record(key, new Date(START.getTime() + 1_000));
    expect(await attempts.countSince(key, START)).toBe(2);
    expect(await attempts.countSince(key, new Date(START.getTime() + 1))).toBe(1);
    await attempts.removeBefore(new Date(START.getTime() + 1));
    expect(await attempts.countSince(key, START)).toBe(1);
    await attempts.clear(key);
    expect(await attempts.countSince(key, START)).toBe(0);
  });
});

describe("team flows on Supabase", () => {
  it("adds a teammate, sets the password through the link once, then logs in and out", async () => {
    const deps = teamDeps();
    const email = uniqueEmail("flow");
    const added = await createMember(deps, { name: "Flow Tester", email, role: "reviewer" });
    const token = tokenOfLink((await issueLink(deps, added, "setup", ORIGIN)).url);
    const done = await completeSetup(deps, token, "a supabase passphrase");
    expect(done?.member).toMatchObject({ id: added.id, role: "reviewer" });
    expect(await completeSetup(deps, token, "a second passphrase")).toBeNull();
    expect(await actorOf(deps, done?.login.kind === "session" ? done.login.cookie : undefined)).toMatchObject({ kind: "member", member: { id: added.id } });

    expect(await logIn(deps, { email, password: "wrong", address: "203.0.113.9" })).toEqual({ ok: false, reason: "failed" });
    const login = await logIn(deps, { email, password: "a supabase passphrase", address: "203.0.113.9" });
    expect(login.ok).toBe(true);
    deps.clock.advance(7 * 24 * HOUR_MS);
    expect(await actorOf(deps, login.ok ? login.cookie : undefined)).toBeNull();
    await deps.store.members.remove(added.id);
  });
});
