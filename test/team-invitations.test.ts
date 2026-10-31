/** Invitations, the teammate emails, the profile and Change password. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MailSendError } from "../lib/mail/mailer.ts";
import { DEFAULT_EMAIL_SETTINGS } from "../lib/mail/email-settings.ts";
import { passwordResetEmail, teammateInvitationEmail } from "../lib/mail/teammate-invitation.ts";
import { TEAM_MESSAGES } from "../lib/team/errors.ts";
import { listPendingInvitations, resendInvitation, revokeInvitation } from "../lib/team/invitations.ts";
import { copyLinkSender, emailLinkSender } from "../lib/team/link-delivery.ts";
import { addMember, listTeam } from "../lib/team/members.ts";
import { verifyPassword } from "../lib/team/password.ts";
import { changePassword, joinName, splitName, updateProfile } from "../lib/team/profile.ts";
import type { Actor, TeamMember } from "../lib/team/schema.ts";
import { actorOf } from "../lib/team/session.ts";
import { openLink } from "../lib/team/setup-links.ts";
import { createMemoryMailer } from "./mail-helpers.ts";
import { ADDRESS, addActiveMember, createTeamContext, MAIL_OFF, ORIGIN, OWNER, REVIEWER, type TeamTestContext, tokenOfLink } from "./team-helpers.ts";

const asMember = (member: TeamMember): Actor => ({ kind: "member", member });
const MAX = { name: "Max Mustermann", email: "max.mustermann@example.org", role: "reviewer" } as const;
const HOUR_MS = 3_600_000;
const LINK = "https://coding-assessment.example.test/r/setup/abc";
const SETTINGS = { ...DEFAULT_EMAIL_SETTINGS, replyTo: "support@example.org" };
const TEAMMATE_INVITATION_SUBJECT = "[Coding Assessment] Join the review team";

describe("teammate emails", () => {
  it("writes the invitation from its template with a Set password button", () => {
    const mail = teammateInvitationEmail({ to: "max@example.org", name: "Max", inviter: "Jordan Blake", role: "Reviewer", link: LINK }, SETTINGS);
    expect(mail.subject).toBe(TEAMMATE_INVITATION_SUBJECT);
    expect(mail.text).toBe(`Hi Max,\n\nJordan Blake added you to Coding Assessment's assessment reviews as Reviewer.\n\nSet password: ${LINK}\n\nThe link works for 48 hours.\n\nSent by Coding Assessment\n`);
    expect(mail.html).toContain(`<a href="${LINK}"`);
    expect(mail.html).toContain("Jordan Blake added you to Coding Assessment&#39;s assessment reviews as Reviewer.");
    expect(mail).toMatchObject({ to: "max@example.org", replyTo: "support@example.org", fromName: "Coding Assessment" });
  });

  it("escapes what a name carries into the HTML, and writes the reset email", () => {
    const mail = passwordResetEmail({ to: "max@example.org", name: "<Max>", inviter: "Jordan", link: LINK }, SETTINGS);
    expect(mail.subject).toBe("[Coding Assessment] Choose a new password");
    expect(mail.html).toContain("Hi &lt;Max&gt;,");
    expect(mail.text).toContain("Your current password keeps working until you use it.");
  });

  it("uses the owner's saved template instead of the default", () => {
    const custom = { ...SETTINGS, templates: { ...SETTINGS.templates, teammate_invitation: { subject: "Join us, {{firstName}}", body: "{{inviter}} invited you.\n\n{{link}}", buttonLabel: "Set password" } } };
    const mail = teammateInvitationEmail({ to: "max@example.org", name: "Max Mustermann", inviter: "Jordan", role: "Owner", link: LINK }, custom);
    expect(mail.subject).toBe("Join us, Max");
    expect(mail.text).toBe(`Jordan invited you.\n\nSet password: ${LINK}\n\nSent by Coding Assessment\n`);
  });
});

describe("invitations", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    owner = await addActiveMember(ctx.deps, OWNER);
  });
  afterEach(() => ctx.cleanup());

  it("emails the link through the mail seam and reports where it went", async () => {
    const { mailer, sent } = createMemoryMailer();
    const send = emailLinkSender(mailer, (member, link) => teammateInvitationEmail({ to: member.email, name: member.name, inviter: owner.name, role: "Reviewer", link: link.url }, SETTINGS));
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, send);
    expect(added.delivery).toEqual({ method: "email", to: MAX.email, expiresAt: new Date(ctx.clock.now().getTime() + 48 * HOUR_MS).toISOString() });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe(TEAMMATE_INVITATION_SUBJECT);
    expect(sent[0]?.text).toContain(`Set password: ${ORIGIN}/r/setup/`);
    const token = tokenOfLink(/Set password: (\S+)/.exec(sent[0]?.text ?? "")?.[1] ?? "");
    expect(await openLink(ctx.deps, token)).toMatchObject({ purpose: "setup", member: { email: MAX.email } });
  });

  it("hands the link back to copy when the email cannot be sent, with the reason", async () => {
    const { mailer } = createMemoryMailer([new MailSendError("Resend answered HTTP 500")]);
    const send = emailLinkSender(mailer, (member, link) => teammateInvitationEmail({ to: member.email, name: member.name, inviter: owner.name, role: "Reviewer", link: link.url }, SETTINGS));
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, send);
    expect(added.delivery).toMatchObject({ method: "copy", problem: TEAM_MESSAGES.mailFailed, url: expect.stringContaining(`${ORIGIN}/r/setup/`) });
  });

  it("lists the invited who have no password yet with the sent date, never the members", async () => {
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, copyLinkSender);
    const sentAt = ctx.clock.now().toISOString();
    expect(await listPendingInvitations(ctx.deps)).toEqual([{ id: added.member.id, name: MAX.name, email: MAX.email, role: "reviewer", sentAt }]);
    expect((await listTeam(ctx.deps)).map(({ email, isPending }) => [email, isPending])).toEqual([[OWNER.email, false], [MAX.email, true]]);
  });

  it("resends with a fresh link that replaces the older one, and moves the sent date", async () => {
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, copyLinkSender);
    const first = added.delivery.method === "copy" ? tokenOfLink(added.delivery.url) : "";
    ctx.clock.advance(2 * HOUR_MS);
    const again = await resendInvitation(ctx.deps, asMember(owner), added.member.id, ORIGIN, copyLinkSender);
    expect(again.purpose).toBe("setup");
    expect(await openLink(ctx.deps, first)).toBeNull();
    expect(await openLink(ctx.deps, again.delivery.method === "copy" ? tokenOfLink(again.delivery.url) : "")).not.toBeNull();
    expect((await listPendingInvitations(ctx.deps))[0]?.sentAt).toBe(ctx.clock.now().toISOString());
  });

  it("revokes a pending invitation and refuses to resend or revoke a member who has a password", async () => {
    const added = await addMember(ctx.deps, asMember(owner), MAX, ORIGIN, copyLinkSender);
    const reviewer = await addActiveMember(ctx.deps, REVIEWER);
    await expect(resendInvitation(ctx.deps, asMember(owner), reviewer.id, ORIGIN, copyLinkSender)).rejects.toThrow(TEAM_MESSAGES.notPending);
    await expect(revokeInvitation(ctx.deps, asMember(owner), reviewer.id)).rejects.toThrow(TEAM_MESSAGES.notPending);
    await expect(revokeInvitation(ctx.deps, asMember(reviewer), added.member.id)).rejects.toThrow(TEAM_MESSAGES.ownersOnly);
    expect(await revokeInvitation(ctx.deps, asMember(owner), added.member.id)).toMatchObject({ id: added.member.id });
    expect(await listPendingInvitations(ctx.deps)).toEqual([]);
    expect(await ctx.store.members.findById(added.member.id)).toBeNull();
  });
});

describe("profile and password", () => {
  let ctx: TeamTestContext;
  let owner: TeamMember;
  let reviewer: TeamMember;
  beforeEach(async () => {
    ctx = await createTeamContext();
    owner = await addActiveMember(ctx.deps, OWNER);
    reviewer = await addActiveMember(ctx.deps, REVIEWER);
  });
  afterEach(() => ctx.cleanup());

  it("splits a name on its last word and joins it again", () => {
    expect(splitName("Max von Berg")).toEqual({ firstName: "Max von", lastName: "Berg" });
    expect(splitName("Ada")).toEqual({ firstName: "Ada", lastName: "" });
    expect(joinName({ firstName: "Ada", lastName: "" })).toBe("Ada");
  });

  it("saves the name and contact email of the logged-in member only, and keeps emails unique", async () => {
    const saved = await updateProfile(ctx.deps, asMember(reviewer), { firstName: "Maxi", lastName: "Reviewer", email: "maxi@example.org", currentPassword: REVIEWER.password }, ADDRESS, MAIL_OFF);
    expect(saved.member).toMatchObject({ id: reviewer.id, name: "Maxi Reviewer", email: "maxi@example.org" });
    expect(await ctx.store.members.findByEmail("maxi@example.org")).toMatchObject({ name: "Maxi Reviewer" });
    await expect(updateProfile(ctx.deps, asMember(reviewer), { firstName: "Max", lastName: "", email: OWNER.email, currentPassword: REVIEWER.password }, ADDRESS, MAIL_OFF)).rejects.toThrow(TEAM_MESSAGES.duplicate(OWNER.email));
    await expect(updateProfile(ctx.deps, { kind: "break-glass" }, { firstName: "Max", lastName: "", email: "x@example.org" }, ADDRESS, MAIL_OFF)).rejects.toThrow(TEAM_MESSAGES.ownLoginOnly);
  });

  it("changes the password after checking the current one, keeps this login and ends the others", async () => {
    await expect(changePassword(ctx.deps, asMember(owner), "not it", "a brand new passphrase", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.wrongPassword);
    const other = await ctx.store.sessions.insert({ tokenHash: "a".repeat(64), memberId: owner.id, createdAt: ctx.clock.now().toISOString(), expiresAt: new Date(ctx.clock.now().getTime() + HOUR_MS).toISOString() });
    expect(other).toBeUndefined();
    const changed = await changePassword(ctx.deps, asMember(owner), OWNER.password, "a brand new passphrase", ADDRESS);
    expect(await verifyPassword("a brand new passphrase", changed.member.passwordHash ?? "")).toBe(true);
    expect(await actorOf(ctx.deps, changed.cookie)).toMatchObject({ kind: "member", member: { id: owner.id } });
    expect(await ctx.store.sessions.find("a".repeat(64))).toBeNull();
    await expect(changePassword(ctx.deps, { kind: "break-glass" }, "x", "a brand new passphrase", ADDRESS)).rejects.toThrow(TEAM_MESSAGES.ownLoginOnly);
  });
});
