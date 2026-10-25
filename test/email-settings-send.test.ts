/** What Settings > Emails shows is what goes out. */
import { afterEach, describe, expect, it } from "vitest";
import { inviteCandidate } from "../lib/admin/invite-candidate.ts";
import { extendDeadline, resendInvitation } from "../lib/admin/manage.ts";
import { saveSender, saveTemplate } from "../lib/mail/email-settings.ts";
import { reopenWalkthrough } from "../lib/services/actions/reopen-walkthrough.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { saveOrganisation } from "../lib/settings/organisation.ts";
import { adminDepsOf, createMemoryMailer, ORIGIN } from "./mail-helpers.ts";
import { submittedInvite } from "./transcription-helpers.ts";

const SENDER = { senderName: "Coding Assessment Hiring", replyTo: "hiring@example.org" };
const reopen = (kind: "re_record" | "missing_video") => ({ kind, days: 5, reason: "Audio was inaudible", notify: true });

describe("the stored templates in the emails that really go out", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  it("the invitation, for the first invite and for Resend email, with the sender name and the candidate contact as reply-to", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const deps = adminDepsOf(ctx, mailer);
    await saveSender(deps.settings, SENDER);
    await saveOrganisation(deps.settings, { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: 6 });
    await saveTemplate(deps.settings, "invitation", { subject: "{{firstName}}: {{challengeTitle}}", body: "Hey {{firstName}}\n\n{{link}}" });
    const outcome = await inviteCandidate(deps, { name: "Grace Hopper", email: "grace@example.com", challengeId: "library-loans" }, ORIGIN);
    await resendInvitation(deps, outcome.invite.token, ORIGIN);
    expect(sent.map((mail) => [mail.subject, mail.fromName, mail.replyTo])).toEqual([
      ["Grace: Library Loans", "Coding Assessment Hiring", "hiring@example.org"],
      ["Grace: Library Loans", "Coding Assessment Hiring", "hiring@example.org"],
    ]);
    expect(sent[0]?.text).toBe(`Hey Grace\n\nStart Assessment: ${outcome.link}\n\nSent by Coding Assessment\n`);
  });

  it("the deadline extended email after Extend deadline, not the invitation again", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const deps = adminDepsOf(ctx, mailer);
    await saveTemplate(deps.settings, "deadline_extended", { subject: "More time, {{firstName}}", body: "Now due {{deadline}}.\n\n{{link}}" });
    const invite = await ctx.newInvite();
    const extended = await extendDeadline(deps, invite.token, { days: 3, reason: "Travelling", notify: true }, ORIGIN);
    expect(extended.isNotified).toBe(true);
    expect(sent.map((mail) => mail.subject)).toEqual(["More time, Ada"]);
    expect(sent[0]?.text).toContain("Now due Nov 2, 2026 at 11:59 PM PT.");
  });

  it("the re-record and missing video emails from their own templates", async () => {
    ctx = await createTestContext();
    const { mailer, sent } = createMemoryMailer();
    const deps = adminDepsOf(ctx, mailer);
    await saveTemplate(deps.settings, "re_record", { subject: "Again please, {{firstName}}", body: "Record it again by {{deadline}}.\n\n{{link}}" });
    await reopenWalkthrough(deps, await submittedInvite(ctx), reopen("re_record"), ORIGIN);
    await reopenWalkthrough(deps, await submittedInvite(ctx, 0), reopen("missing_video"), ORIGIN);
    expect(sent.map((mail) => mail.subject)).toEqual(["Again please, Ada", "[Coding Assessment] Your walkthrough video is missing"]);
    expect(sent[0]?.text).toContain("Record walkthrough: ");
    expect(sent[1]?.text).toContain("not the video that goes with it");
  });
});
