/** The login check reads the session and its member in one go where the store can join them (lib/team/session.ts). */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { actorOf, startSession } from "../lib/team/session.ts";
import type { TeamDeps } from "../lib/team/deps.ts";
import type { TeamStore } from "../lib/team/store.ts";
import { addActiveMember, createTeamContext, REVIEWER, type TeamTestContext } from "./team-helpers.ts";

let ctx: TeamTestContext;
let calls: Record<string, number>;

/** The JSON store, counting its reads, with the joined read the hosted store offers (two-factor included when `withTwoFactor`). */
function joining(store: TeamStore, withTwoFactor = false): TeamStore {
  const count = (key: string) => {
    calls = { ...calls, [key]: (calls[key] ?? 0) + 1 };
  };
  return {
    ...store,
    members: { ...store.members, findById: (id) => (count("members.findById"), store.members.findById(id)) },
    twoFactor: { ...store.twoFactor, find: (memberId) => (count("twoFactor.find"), store.twoFactor.find(memberId)) },
    sessions: {
      ...store.sessions,
      find: (tokenHash) => (count("sessions.find"), store.sessions.find(tokenHash)),
      async findWithMember(tokenHash) {
        count("sessions.findWithMember");
        const session = await store.sessions.find(tokenHash);
        if (session === null) return null;
        const member = await store.members.findById(session.memberId);
        if (member === null) throw new Error("the session's member is missing");
        if (!withTwoFactor) return { session, member };
        return { session, member, hasTwoFactor: (await store.twoFactor.find(member.id))?.enabledAt != null };
      },
    },
  };
}

beforeEach(async () => {
  ctx = await createTeamContext();
  calls = {};
});
afterEach(() => ctx.cleanup());

describe("actorOf", () => {
  it("uses the joined read when the store has one: one read for session and member", async () => {
    const member = await addActiveMember(ctx.deps, REVIEWER);
    const cookie = await startSession(ctx.deps, member);
    const deps: TeamDeps = { ...ctx.deps, store: joining(ctx.store) };
    const actor = await actorOf(deps, cookie);
    expect(actor?.kind === "member" ? actor.member.email : null).toBe(REVIEWER.email);
    expect(calls).toEqual({ "sessions.findWithMember": 1 });
    expect(await actorOf(deps, "0".repeat(64))).toBeNull();
  });

  it("falls back to two reads on a store without the joined read", async () => {
    const member = await addActiveMember(ctx.deps, REVIEWER);
    const cookie = await startSession(ctx.deps, member);
    const { findWithMember: _joined, ...plainSessions } = joining(ctx.store).sessions;
    const deps: TeamDeps = { ...ctx.deps, store: { ...joining(ctx.store), sessions: plainSessions } };
    const actor = await actorOf(deps, cookie);
    expect(actor?.kind).toBe("member");
    expect(calls).toEqual({ "sessions.find": 1, "members.findById": 1 });
  });

  it("takes two-factor from the joined read: no second read while two-factor is required", async () => {
    const required = await createTeamContext({ requireTwoFactor: true });
    try {
      const member = await addActiveMember(required.deps, REVIEWER);
      const cookie = await startSession(required.deps, member);
      const deps: TeamDeps = { ...required.deps, store: joining(required.store, true) };
      expect(await actorOf(deps, cookie)).toBeNull();
      expect(calls).toEqual({ "sessions.findWithMember": 1 });
      calls = {};
      const plain: TeamDeps = { ...required.deps, store: joining(required.store) };
      expect(await actorOf(plain, cookie)).toBeNull();
      expect(calls).toEqual({ "sessions.findWithMember": 1, "twoFactor.find": 1 });
    } finally {
      await required.cleanup();
    }
  });
});
