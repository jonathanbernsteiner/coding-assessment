/** The invitation email. */
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_SETTINGS, type EmailSettings } from "../lib/mail/email-settings.ts";
import { inviteEmail, type InviteEmailInput, timeLimitText } from "../lib/mail/invite-email.ts";

const LINK = `https://coding-assessment.example.test/c/${"a".repeat(64)}`;
const DEADLINE = new Date("2026-10-31T06:59:59.000Z");
const textOf = (html: string) => html.replace(/<title>.*?<\/title>/, "").replace(/<style>.*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1").trim();
const input = (overrides: Partial<InviteEmailInput> = {}): InviteEmailInput => ({ to: "ada@example.com", name: "Ada Lovelace", link: LINK, deadline: DEADLINE, challengeTitle: "Library Loans", timeLimitMinutes: 30, ...overrides });

describe("invitation email with the default settings", () => {
  it("says it with Coding Assessment, the assessment, its 30 minutes, the walkthrough after it, the deadline in PT and support@example.org for questions", () => {
    expect([30, 60, 75, 120, 1].map(timeLimitText)).toEqual(["30 minutes", "1 hour", "1 hour 15 minutes", "2 hours", "1 minute"]);
    const email = inviteEmail(input(), DEFAULT_EMAIL_SETTINGS);
    expect(email.subject).toBe("[Coding Assessment] Assessment invitation");
    expect(email.to).toBe("ada@example.com");
    expect(email.replyTo).toBe("support@example.org");
    expect(email.fromName).toBe("Coding Assessment");
    expect(textOf(email.html)).toBe(
      "Coding Assessment Hi Ada Lovelace, Coding Assessment would like you to do the Library Loans assessment by Oct 30, 2026 at 11:59 PM PT. Plan 30 minutes for the task and some extra time for a recorded video walkthrough. Start Assessment Questions? Reach out to support@example.org. Sent by Coding Assessment",
    );
    expect(email.html).toContain("<title>[Coding Assessment] Assessment invitation</title>");
  });

  it("has exactly one button, Start Assessment, to the candidate's link, and a mailto for questions", () => {
    const { html } = inviteEmail(input({ name: "Ada" }), DEFAULT_EMAIL_SETTINGS);
    const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[1], match[2]]);
    expect(links).toEqual([
      [LINK, "Start Assessment"],
      ["mailto:support@example.org", "support@example.org"],
    ]);
  });

  it("carries the same text and the link in the plain text part", () => {
    const { text } = inviteEmail(input(), DEFAULT_EMAIL_SETTINGS);
    expect(text).toBe(
      `Hi Ada Lovelace,\n\nCoding Assessment would like you to do the Library Loans assessment by Oct 30, 2026 at 11:59 PM PT. Plan 30 minutes for the task and some extra time for a recorded video walkthrough.\n\nStart Assessment: ${LINK}\n\nQuestions? Reach out to support@example.org.\n\nSent by Coding Assessment\n`,
    );
  });

  it("escapes a name that looks like markup", () => {
    const { html } = inviteEmail(input({ to: "x@example.com", name: `<script>alert("x")</script> & Co`, link: `${LINK}?a="b"` }), DEFAULT_EMAIL_SETTINGS);
    expect(html).not.toContain("<script>");
    expect(html).toContain("Hi &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co,");
    expect(html).toContain(`href="${LINK}?a=&quot;b&quot;"`);
  });
});

describe("invitation email with the owner's settings", () => {
  const invitation = {
    subject: "{{firstName}}, your {{challengeTitle}} assessment",
    body: "Hey {{firstName}},\n\nYour {{challengeTitle}} task is due {{deadline}}.\nGood luck!\n\n{{link}}\n\nOr open {{link}} by hand.",
    buttonLabel: "Start Assessment",
  };
  const custom: EmailSettings = { ...DEFAULT_EMAIL_SETTINGS, senderName: "Coding Assessment Hiring", replyTo: "hiring@example.org", templates: { ...DEFAULT_EMAIL_SETTINGS.templates, invitation } };

  it("fills every placeholder, keeps line breaks and uses the sender name and reply-to", () => {
    const email = inviteEmail(input(), custom);
    expect(email.subject).toBe("Ada, your Library Loans assessment");
    expect(email.fromName).toBe("Coding Assessment Hiring");
    expect(email.replyTo).toBe("hiring@example.org");
    expect(email.html).toContain("Your Library Loans task is due Oct 30, 2026 at 11:59 PM PT.<br>Good luck!");
    expect(email.text).toBe(`Hey Ada,\n\nYour Library Loans task is due Oct 30, 2026 at 11:59 PM PT.\nGood luck!\n\nStart Assessment: ${LINK}\n\nOr open ${LINK} by hand.\n\nSent by Coding Assessment\n`);
  });

  it("makes a {{link}} on its own line the button and an inline one a plain link", () => {
    const { html } = inviteEmail(input(), custom);
    const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[1], match[2]]);
    expect(links).toEqual([
      [LINK, "Start Assessment"],
      [LINK, LINK],
    ]);
  });

  it("sends the deadline extended email from its own template after Extend deadline", () => {
    const email = inviteEmail(input(), DEFAULT_EMAIL_SETTINGS, "deadline_extended");
    expect(email.subject).toBe("[Coding Assessment] More time for your assessment");
    expect(email.text).toContain("the new deadline is Oct 30, 2026 at 11:59 PM PT.");
    expect(email.text).toContain(`Start Assessment: ${LINK}`);
  });

  it("escapes markup the owner typed into the text", () => {
    const { html } = inviteEmail(input(), { ...custom, templates: { ...custom.templates, invitation: { ...invitation, body: `<b>Hi</b> {{name}} & "friends"\n\n{{link}}` } } });
    expect(html).toContain("&lt;b&gt;Hi&lt;/b&gt; Ada Lovelace &amp; &quot;friends&quot;");
    expect(html).not.toContain("<b>");
  });
});
