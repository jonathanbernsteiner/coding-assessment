import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_SETTINGS } from "../lib/mail/email-settings.ts";
import { type EmailChangeMail, EMAIL_CHANGE_LINK_MS, confirmEmailChange, openEmailChange, type SecurityEmail } from "../lib/team/email-change.ts";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { logIn } from "../lib/team/login.ts";
import { changePassword, updateProfile } from "../lib/team/profile.ts";
import { issueLink, openLink } from "../lib/team/setup-links.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { actorOf } from "../lib/team/session.ts";
import { ADDRESS, addActiveMember, createTeamContext, MAIL_OFF, ORIGIN, OWNER, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const NEW_EMAIL = "max.new@example.org";
const asMember = (member: TeamMember): Actor => ({ kind: "member", member });
const form = (email: string, currentPassword?: string) => ({ firstName: "Max", lastName: "Reviewer", email, ...(currentPassword === undefined ? {} : { currentPassword }) });

describe("changing the login email", () => {
  let ctx: TeamTestContext;
  let reviewer: TeamMember;
  let sent: SecurityEmail[];
  let mailOn: EmailChangeMail;
  beforeEach(async () => {
    ctx = await createTeamContext();
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
    await addActiveMember(ctx.deps, OWNER);
    sent = [];
    mailOn = { isMailReady: true, origin: ORIGIN, look: DEFAULT_EMAIL_SETTINGS, send: async (message) => void sent.push(message) };
  });
  afterEach(() => ctx.cleanup());

  const sessionOf = async (email: string, password: string) => {
    const outcome = await logIn(ctx.deps, { email, password, address: ADDRESS });
    return outcome.ok ? outcome.cookie : undefined;
  };
  const tokenIn = (message: SecurityEmail | undefined) => /\/r\/email\/([A-Za-z0-9_-]{43})/.exec(message?.text ?? "")?.[1] ?? "";

  it("with email on, changes nothing until the new address confirms, and tells the old address", async () => {
    const other = await sessionOf(REVIEWER.email, REVIEWER.password);
    const saved = await updateProfile(ctx.deps, asMember(reviewer), form(NEW_EMAIL, REVIEWER.password), ADDRESS, mailOn);
    expect(saved.emailChange).toEqual({ kind: "pending", newEmail: NEW_EMAIL });
    expect(saved.member.email).toBe(REVIEWER.email);
    expect((await ctx.store.members.findById(reviewer.id))?.email).toBe(REVIEWER.email);
    expect(sent.map(({ to, subject }) => [to, subject])).toEqual([[NEW_EMAIL, "[Coding Assessment] Confirm your new login email"], [REVIEWER.email, "[Coding Assessment] Your login email is being changed"]]);
    expect(sent[1]?.text).toContain(NEW_EMAIL);
    expect(sent[1]?.text).not.toMatch(/\/r\/email\//);
    const token = tokenIn(sent[0]);
    expect(await openEmailChange(ctx.deps, token)).toEqual({ newEmail: NEW_EMAIL });
    expect((await ctx.store.members.findById(reviewer.id))?.email).toBe(REVIEWER.email);
    expect(await confirmEmailChange(ctx.deps, token)).toMatchObject({ id: reviewer.id, email: NEW_EMAIL });
    expect(await actorOf(ctx.deps, other)).toBeNull();
    expect(await sessionOf(REVIEWER.email, REVIEWER.password)).toBeUndefined();
    expect(await sessionOf(NEW_EMAIL, REVIEWER.password)).toBeDefined();
    expect(await confirmEmailChange(ctx.deps, token)).toBeNull();
  });

  it("with email off, changes at once, ends the other logins and keeps this one on a fresh session", async () => {
    const other = await sessionOf(REVIEWER.email, REVIEWER.password);
    const saved = await updateProfile(ctx.deps, asMember(reviewer), form(NEW_EMAIL, REVIEWER.password), ADDRESS, MAIL_OFF);
    expect(saved.emailChange?.kind).toBe("changed");
    expect(saved.member.email).toBe(NEW_EMAIL);
    expect(await actorOf(ctx.deps, other)).toBeNull();
    const cookie = saved.emailChange?.kind === "changed" ? saved.emailChange.cookie : undefined;
    expect(await actorOf(ctx.deps, cookie)).toMatchObject({ kind: "member", member: { email: NEW_EMAIL } });
  });

  it("lets the link expire after a day, and a new password cancels a waiting change", async () => {
    await updateProfile(ctx.deps, asMember(reviewer), form(NEW_EMAIL, REVIEWER.password), ADDRESS, mailOn);
    ctx.clock.advance(EMAIL_CHANGE_LINK_MS);
    expect(await confirmEmailChange(ctx.deps, tokenIn(sent[0]))).toBeNull();
    await updateProfile(ctx.deps, asMember(reviewer), form("someone.else@evil.test", REVIEWER.password), ADDRESS, mailOn);
    await changePassword(ctx.deps, asMember(reviewer), REVIEWER.password, "a brand new passphrase", ADDRESS);
    expect(await confirmEmailChange(ctx.deps, tokenIn(sent[2]))).toBeNull();
    expect((await ctx.store.members.findById(reviewer.id))?.email).toBe(REVIEWER.email);
  });

  it("refuses an email someone on the team has, also when it was taken while the link waited, and only the newest link works", async () => {
    await expect(updateProfile(ctx.deps, asMember(reviewer), form(OWNER.email, REVIEWER.password), ADDRESS, mailOn)).rejects.toThrow(TEAM_MESSAGES.duplicate(OWNER.email));
    await updateProfile(ctx.deps, asMember(reviewer), form(NEW_EMAIL, REVIEWER.password), ADDRESS, mailOn);
    await updateProfile(ctx.deps, asMember(reviewer), form("max.other@example.org", REVIEWER.password), ADDRESS, mailOn);
    expect(await confirmEmailChange(ctx.deps, tokenIn(sent[0]))).toBeNull();
    await addActiveMember(ctx.deps, { name: "Nina Newcomer", email: "max.other@example.org", role: "reviewer", password: "nina passphrase three" });
    await expect(confirmEmailChange(ctx.deps, tokenIn(sent[2]))).rejects.toThrow(TEAM_MESSAGES.duplicate("max.other@example.org"));
    expect(await openEmailChange(ctx.deps, "not a token")).toBeNull();
  });

  it("voids a reset link mailed to the old address once the new email is confirmed, or changed at once", async () => {
    const reset = tokenOfLink((await issueLink(ctx.deps, reviewer, "reset", ORIGIN)).url);
    await updateProfile(ctx.deps, asMember(reviewer), form(NEW_EMAIL, REVIEWER.password), ADDRESS, mailOn);
    expect(await openLink(ctx.deps, reset)).not.toBeNull();
    await confirmEmailChange(ctx.deps, tokenIn(sent[0]));
    expect(await openLink(ctx.deps, reset)).toBeNull();
    const moved = { ...reviewer, email: NEW_EMAIL };
    const again = tokenOfLink((await issueLink(ctx.deps, moved, "reset", ORIGIN)).url);
    await updateProfile(ctx.deps, asMember(moved), form("max.third@example.org", REVIEWER.password), ADDRESS, MAIL_OFF);
    expect(await openLink(ctx.deps, again)).toBeNull();
  });

  it("voids open reset links when the password changes", async () => {
    const reset = tokenOfLink((await issueLink(ctx.deps, reviewer, "reset", ORIGIN)).url);
    await changePassword(ctx.deps, asMember(reviewer), REVIEWER.password, "a brand new passphrase", ADDRESS);
    expect(await openLink(ctx.deps, reset)).toBeNull();
  });
});
