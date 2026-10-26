/** One render reads the member list once however many loaders ask; a change to a member is seen at once (lib/team/storage/member-list-once.ts). */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TeamStore } from "../lib/team/store.ts";
import { withMemberListOnce } from "../lib/team/storage/member-list-once.ts";
import { addActiveMember, createTeamContext, OWNER, REVIEWER, type TeamTestContext } from "./team-helpers.ts";

let ctx: TeamTestContext;
let lists: number;

const counting = (store: TeamStore): TeamStore => ({ ...store, members: { ...store.members, list: () => ((lists += 1), store.members.list()) } });

beforeEach(async () => {
  ctx = await createTeamContext();
  lists = 0;
});
afterEach(() => ctx.cleanup());

describe("withMemberListOnce", () => {
  it("reads the list once for every caller", async () => {
    await addActiveMember(ctx.deps, OWNER);
    const store = withMemberListOnce(counting(ctx.store));
    const [first, second] = await Promise.all([store.members.list(), store.members.list()]);
    expect(first).toBe(second);
    expect((await store.members.list()).map((member) => member.email)).toEqual([OWNER.email]);
    expect(lists).toBe(1);
  });

  it("reads again after a change to a member", async () => {
    const owner = await addActiveMember(ctx.deps, OWNER);
    const store = withMemberListOnce(counting(ctx.store));
    await store.members.list();
    await store.members.update(owner.id, { name: "Renamed Owner" });
    expect((await store.members.list())[0]?.name).toBe("Renamed Owner");
    await addActiveMember({ ...ctx.deps, store }, REVIEWER);
    expect((await store.members.list()).length).toBe(2);
    expect(lists).toBe(3);
  });
});
