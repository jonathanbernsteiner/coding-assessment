/** Invite Candidate on the company side: duplicate check, the invitation email, and the fallback without email. */
import { afterEach, describe, expect, it } from "vitest";
import { ADMIN_MESSAGES } from "../lib/admin/errors.ts";
import { inviteCandidate } from "../lib/admin/invite-candidate.ts";
import { removeCandidate } from "../lib/admin/manage.ts";
import { MailSendError } from "../lib/mail/mailer.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";

const ADA = { name: "Ada Lovelace", email: "ada@example.com", challengeId: "library-loans" };

describe("Invite Candidate", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  it("stores the invite, emails the link and records when it went out", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const outcome = await inviteCandidate(adminDepsOf(ctx, mailer), ADA, ORIGIN);
    expect(outcome).toMatchObject({ isEmailed: true, notice: null, link: `${ORIGIN}/c/${outcome.invite.token}` });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "ada@example.com", subject: "[Coding Assessment] Assessment invitation" });
    expect(sent[0]?.html).toContain(`href="${outcome.link}"`);
    const stored = await ctx.deps.invites.findByToken(outcome.invite.token);
    expect(stored?.emailedAt).toBe(ctx.clock.now().toISOString());
    expect(stored?.state.status).toBe("invited");
  });

  it("refuses an email already invited, whatever its case, until that candidate is removed", async () => {
    ctx = await createTestContext();
    const deps = adminDepsOf(ctx, createMemoryMailer().mailer);
    const first = await inviteCandidate(deps, ADA, ORIGIN);
    const again = inviteCandidate(deps, { name: "Ada L.", email: "ada@example.com", challengeId: "library-loans" }, ORIGIN);
    await expect(again).rejects.toThrow("Candidate with email ada@example.com has already been invited to this assessment.");
    await removeCandidate(deps, first.invite.token);
    const second = await inviteCandidate(deps, ADA, ORIGIN);
    expect(second.invite.token).not.toBe(first.invite.token);
  });

  it("creates the invite without email while sending is not set up, and says so", async () => {
    ctx = await createTestContext();
    const outcome = await inviteCandidate(adminDepsOf(ctx, null), ADA, ORIGIN);
    expect(outcome).toMatchObject({ isEmailed: false, notice: ADMIN_MESSAGES.mailNotReady });
    expect((await ctx.deps.invites.findByToken(outcome.invite.token))?.emailedAt).toBeNull();
  });

  it("keeps the invite when sending fails, so its link can be copied", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer([new MailSendError("Resend answered HTTP 403")]);
    const outcome = await inviteCandidate(adminDepsOf(ctx, mailer), ADA, ORIGIN);
    expect(outcome).toMatchObject({ isEmailed: false, notice: ADMIN_MESSAGES.sendFailed });
    expect(sent).toHaveLength(0);
    expect((await ctx.deps.invites.findByToken(outcome.invite.token))?.emailedAt).toBeNull();
  });

  it("stores emails trimmed and lower case, also through pnpm invite's createInvite", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    expect(invite.email).toBe("ada@example.com");
    const { createInvite } = await import("../lib/services/create-invite.ts");
    const shouted = await createInvite(ctx.deps, { name: "Grace", email: "  Grace.Hopper@Example.COM " });
    expect(shouted.email).toBe("grace.hopper@example.com");
    expect(await ctx.deps.invites.listByEmail("grace.hopper@example.com")).toHaveLength(1);
  });
});
