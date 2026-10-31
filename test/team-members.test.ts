import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { copyLinkSender } from "../lib/team/link-delivery.ts";
import { addMember, changeRole, listTeam, removeMember, sendPasswordLink } from "../lib/team/members.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { addActiveMember, createTeamContext, ORIGIN, OWNER, REVIEWER, type TeamTestContext } from "./team-helpers.ts";

const asMember = (member: TeamMember): Actor => ({ kind: "member", member });
const BREAK_GLASS: Actor = { kind: "break-glass" };
const MAX = { name: "Max Mustermann", email: "max.mustermann@example.org", role: "reviewer" } as const;

describe("team management", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    owner = await addActiveMember(ctx.deps, OWNER);
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  it("lets an owner add a teammate, who gets a setup link to copy", async () => {
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, copyLinkSender);
    expect(added.member).toMatchObject({ name: MAX.name, email: "max.mustermann@example.org", role: "reviewer", passwordHash: null, lastLoginAt: null });
    expect(added.purpose).toBe("setup");
    expect(added.delivery).toMatchObject({ method: "copy", url: expect.stringMatching(/^https:\/\/coding-assessment\.example\.test\/r\/setup\//) });
    expect((await listTeam(ctx.deps)).find((member) => member.email === "max.mustermann@example.org")).toEqual({
      id: added.member.id,
      name: MAX.name,
      email: "max.mustermann@example.org",
      role: "reviewer",
      createdAt: added.member.createdAt,
      lastLoginAt: null,
      isPending: true,
      displayName: null,
      isMachine: false,
    });
  });

  it("refuses an email that is already on the team", async () => {
    await expect(addMember(ctx.deps, asMember(owner), { name: "Max Again", email: REVIEWER.email, role: "owner" }, ORIGIN, copyLinkSender)).rejects.toThrow(TEAM_MESSAGES.duplicate(REVIEWER.email));
  });

  it("keeps reviewers to looking: no adding, role changes, links or removals", async () => {
    const actor = asMember(reviewer);
    const attempts = [
      addMember(ctx.deps, actor, { ...MAX, email: "max2@example.org" }, ORIGIN, copyLinkSender),
      changeRole(ctx.deps, actor, owner.id, "reviewer"),
      sendPasswordLink(ctx.deps, actor, owner.id, ORIGIN, copyLinkSender),
      removeMember(ctx.deps, actor, owner.id),
    ];
    for (const attempt of attempts) await expect(attempt).rejects.toThrow(TEAM_MESSAGES.ownersOnly);
    expect(await ctx.store.members.list()).toHaveLength(2);
    expect((await listTeam(ctx.deps)).map(({ role }) => role)).toEqual(["owner", "reviewer"]);
  });

  it("lets an owner change roles and remove teammates, never themselves", async () => {
    expect(await changeRole(ctx.deps, asMember(owner), reviewer.id, "owner")).toMatchObject({ role: "owner" });
    await expect(changeRole(ctx.deps, asMember(owner), owner.id, "reviewer")).rejects.toThrow(TEAM_MESSAGES.notYourself);
    await expect(removeMember(ctx.deps, asMember(owner), owner.id)).rejects.toThrow(TEAM_MESSAGES.notYourself);
    expect(await removeMember(ctx.deps, asMember(owner), reviewer.id)).toMatchObject({ id: reviewer.id });
    expect(await ctx.store.members.list()).toHaveLength(1);
    await expect(removeMember(ctx.deps, asMember(owner), reviewer.id)).rejects.toThrow(TEAM_MESSAGES.notFound);
  });

  it("always keeps an owner", async () => {
    const second = await addActiveMember(ctx.deps, { name: "Isaac Owner", email: "isaac@example.org", role: "owner", password: "isaac passphrase" });
    await changeRole(ctx.deps, asMember(second), owner.id, "reviewer");
    await expect(removeMember(ctx.deps, BREAK_GLASS, second.id)).rejects.toThrow(TEAM_MESSAGES.lastOwner);
    await expect(changeRole(ctx.deps, BREAK_GLASS, second.id, "reviewer")).rejects.toThrow(TEAM_MESSAGES.lastOwner);
  });

  it("gives an owner a reset link for a teammate with a password, never their own, and a setup link for the pending", async () => {
    expect((await sendPasswordLink(ctx.deps, asMember(owner), reviewer.id, ORIGIN, copyLinkSender)).purpose).toBe("reset");
    await expect(sendPasswordLink(ctx.deps, asMember(owner), owner.id, ORIGIN, copyLinkSender)).rejects.toThrow(TEAM_MESSAGES.ownPasswordLink);
    expect(await ctx.store.links.latestOf(owner.id)).toBeNull();
    const pending = await addMember(ctx.deps, asMember(owner), { ...MAX, email: "max@example.com" }, ORIGIN, copyLinkSender);
    expect((await sendPasswordLink(ctx.deps, asMember(owner), pending.member.id, ORIGIN, copyLinkSender)).purpose).toBe("setup");
  });

  it("lets the break-glass login set the team up", async () => {
    const added = await addMember(ctx.deps, BREAK_GLASS, { name: "Casey", email: "casey@example.org", role: "owner" }, ORIGIN, copyLinkSender);
    expect(added.member.role).toBe("owner");
    expect(await removeMember(ctx.deps, BREAK_GLASS, reviewer.id)).toMatchObject({ id: reviewer.id });
  });

  it("keeps an owner who can log in: an invited owner without a password does not count (security review, finding 7)", async () => {
    await addMember(ctx.deps, asMember(owner), { name: "Ivy Invited", email: "ivy@example.org", role: "owner" }, ORIGIN, copyLinkSender);
    const other = await addActiveMember(ctx.deps, { name: "Olga Owner", email: "olga@example.org", role: "owner", password: "olga passphrase four" });
    await removeMember(ctx.deps, asMember(other), owner.id);
    await expect(removeMember(ctx.deps, asMember(owner), other.id)).rejects.toThrow();
    await expect(changeRole(ctx.deps, BREAK_GLASS, other.id, "reviewer")).rejects.toThrow(TEAM_MESSAGES.lastOwner);
  });
});
