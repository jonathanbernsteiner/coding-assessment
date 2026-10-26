/** The email templates (Settings > Emails): placeholders per type, their checks, the sender form, and where it is all stored. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "../lib/mail/email-defaults.ts";
import { senderFieldProblems, templateFieldProblems, templateSchemaFor } from "../lib/mail/email-settings-schema.ts";
import { DEFAULT_EMAIL_SETTINGS, loadEmailSettings, saveEmailSettings, saveSender, saveTemplate } from "../lib/mail/email-settings.ts";
import { EMAIL_TYPE_INFO, EMAIL_TYPES } from "../lib/mail/email-types.ts";
import { withDisplayName } from "../lib/mail/sender.ts";
import { bodyText, placeholderProblems, placeholdersIn, subjectText, TEMPLATE_MESSAGES } from "../lib/mail/template.ts";
import { renderTypedEmail, typedEmail } from "../lib/mail/typed-email.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";

const VALUES = { name: "Ada Lovelace", firstName: "Ada", challengeTitle: "Library Loans", deadline: "Oct 30, 2026 at 11:59 PM PT", timeLimit: "30 minutes", link: "https://x.test/c/1" } as const;
const CANDIDATE = EMAIL_TYPE_INFO.invitation.placeholders;
const valid = { subject: "[Coding Assessment] {{challengeTitle}}", body: "Hi {{firstName}},\n\n{{link}}", buttonLabel: "Start Assessment" };

describe("placeholders", () => {
  it("finds the known ones, each once, also with spaces inside the braces", () => {
    expect(placeholdersIn("{{ firstName }} {{link}} {{firstName}} {{nope}}")).toEqual(["firstName", "link"]);
    expect(subjectText("Hi {{ firstName }}, {{challengeTitle}}", VALUES)).toBe("Hi Ada, Library Loans");
  });

  it("names placeholders the email does not have, and stray braces, in one sentence each", () => {
    expect(placeholderProblems("Hi {{first_name}} and {{candidate}} {{candidate}}", CANDIDATE)).toEqual([TEMPLATE_MESSAGES.unknown("candidate", CANDIDATE), TEMPLATE_MESSAGES.unclosed]);
    expect(placeholderProblems("Hi {{firstName}", CANDIDATE)).toEqual([TEMPLATE_MESSAGES.unclosed]);
    expect(placeholderProblems("Hi }} there", CANDIDATE)).toEqual([TEMPLATE_MESSAGES.unclosed]);
    expect(placeholderProblems("Hi {{firstName}}, due {{deadline}}", CANDIDATE)).toEqual([]);
    expect(TEMPLATE_MESSAGES.unknown("role", CANDIDATE)).toBe("{{role}} is not available in this email. Use {{name}}, {{firstName}}, {{assessmentTitle}}, {{deadline}}, {{timeLimit}}, {{link}}, {{company}}, {{contactEmail}}.");
  });

  it("refuses a known placeholder in an email that has no value for it", () => {
    expect(placeholderProblems("You are {{role}}", CANDIDATE)).toEqual([TEMPLATE_MESSAGES.unknown("role", CANDIDATE)]);
    expect(placeholderProblems("You are {{role}}", EMAIL_TYPE_INFO.teammate_invitation.placeholders)).toEqual([]);
    expect(templateFieldProblems("password_reset", { subject: "Hi {{role}}", body: "{{challengeTitle}}\n\n{{link}}" })).toEqual({
      subject: [TEMPLATE_MESSAGES.unknown("role", EMAIL_TYPE_INFO.password_reset.placeholders)],
      body: [TEMPLATE_MESSAGES.unknown("challengeTitle", EMAIL_TYPE_INFO.password_reset.placeholders)],
    });
  });

  it("leaves a placeholder without a value as typed and keeps one line subjects", () => {
    expect(bodyText("Hi {{nope}} {{role}}\n\n{{link}}", VALUES, "Start")).toBe("Hi {{nope}} {{role}}\n\nStart: https://x.test/c/1");
    expect(subjectText("Hi\n{{name}}   there", VALUES)).toBe("Hi Ada Lovelace there");
  });
});

describe("the default templates", () => {
  it("are valid for their own type and use only their own placeholders", () => {
    EMAIL_TYPES.forEach((type) => {
      expect(templateSchemaFor(type).parse(DEFAULT_TEMPLATES[type])).toEqual(DEFAULT_TEMPLATES[type]);
    });
  });

  it("render each type with its button label", () => {
    const teammate = { name: "Max Mustermann", firstName: "Max", inviter: "Jordan", role: "Reviewer", link: "https://x.test/r/setup/1", linkHours: "48" };
    expect(renderTypedEmail("invitation", DEFAULT_EMAIL_SETTINGS, VALUES).text).toContain("Start Assessment: https://x.test/c/1");
    expect(renderTypedEmail("deadline_extended", DEFAULT_EMAIL_SETTINGS, VALUES).subject).toBe("[Coding Assessment] More time for your assessment");
    expect(renderTypedEmail("re_record", DEFAULT_EMAIL_SETTINGS, VALUES).text).toContain("Record walkthrough: https://x.test/c/1");
    expect(renderTypedEmail("missing_video", DEFAULT_EMAIL_SETTINGS, VALUES).subject).toBe("[Coding Assessment] Your walkthrough video is missing");
    expect(renderTypedEmail("teammate_invitation", DEFAULT_EMAIL_SETTINGS, teammate).text).toBe(
      "Hi Max Mustermann,\n\nJordan added you to Coding Assessment's assessment reviews as Reviewer.\n\nSet password: https://x.test/r/setup/1\n\nThe link works for 48 hours.\n\nSent by Coding Assessment\n",
    );
    expect(renderTypedEmail("password_reset", DEFAULT_EMAIL_SETTINGS, teammate).text).toContain("Set new password: https://x.test/r/setup/1");
  });
});

describe("the forms", () => {
  it("accept a valid template, trimming the text and normalising line breaks", () => {
    expect(templateSchemaFor("invitation").parse({ ...valid, body: "  Hi\r\n\r\n{{link}}  " })).toEqual({ subject: valid.subject, body: "Hi\n\n{{link}}", buttonLabel: "Start Assessment" });
  });

  it("refuse a body without {{link}}, {{link}} in the subject and unknown placeholders, by field", () => {
    const problems = templateFieldProblems("invitation", { subject: "Go: {{link}}", body: "Hi {{fullName}}" });
    expect(problems.subject).toEqual([TEMPLATE_MESSAGES.subjectNoLink]);
    expect(problems.body).toEqual([TEMPLATE_MESSAGES.unknown("fullName", CANDIDATE), TEMPLATE_MESSAGES.bodyNeedsLink]);
    expect(templateFieldProblems("invitation", { subject: " ", body: "" })).toEqual({ subject: ["Enter a subject."], body: ["Enter the email text.", TEMPLATE_MESSAGES.bodyNeedsLink] });
    expect(templateFieldProblems("invitation", { ...valid, body: `{{link}} ${"x".repeat(5_000)}` }).body).toEqual(["Keep it under 5000 characters."]);
  });

  it("refuse sender names that would break the From header, bad reply-to addresses and empty fields", () => {
    expect(Object.keys(senderFieldProblems({ senderName: 'Coding Assessment "HR" <x>', replyTo: "not an email" }))).toEqual(["senderName"]);
    expect(senderFieldProblems({ senderName: "Coding Assessment\r\nBcc: x@y.z" }).senderName).toBeDefined();
    expect(senderFieldProblems({ senderName: "Coding Assessment" })).toEqual({});
  });

  it("put the display name in front of INVITE_FROM's address", () => {
    expect(withDisplayName("Coding Assessment <noreply@example.org>", "Coding Assessment Hiring")).toBe('"Coding Assessment Hiring" <noreply@example.org>');
    expect(withDisplayName("noreply@example.org", 'Bad "name"\n')).toBe('"Bad name" <noreply@example.org>');
    expect(withDisplayName("noreply@example.org", "  ")).toBe("noreply@example.org");
  });
});

describe("stored email settings", () => {
  let dir = "";
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("are the defaults until saved; one card's save keeps the rest; a broken file falls back to the defaults", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-settings-"));
    const settings = createJsonFileSettingsRepository(dir);
    expect(await loadEmailSettings(settings)).toEqual(DEFAULT_EMAIL_SETTINGS);
    await saveTemplate(settings, "re_record", valid);
    await saveSender(settings, { senderName: "Coding Assessment Hiring", replyTo: " Hiring@Example.org " });
    const loaded = await loadEmailSettings(settings);
    expect(loaded).toMatchObject({ senderName: "Coding Assessment Hiring", replyTo: "support@example.org", templates: { ...DEFAULT_TEMPLATES, re_record: valid } });
    expect(await settings.read("email")).not.toHaveProperty("replyTo");
    await settings.write("email", { subject: "no body" });
    expect(await loadEmailSettings(settings)).toEqual(DEFAULT_EMAIL_SETTINGS);
  });

  it("read the document from an older version (the invitation at the top level) and fill the other types with defaults", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-settings-"));
    const settings = createJsonFileSettingsRepository(dir);
    await settings.write("email", { senderName: "Coding Assessment", replyTo: "support@example.org", subject: "Old subject {{firstName}}", body: "Old text\n\n{{link}}" });
    const loaded = await loadEmailSettings(settings);
    expect(loaded.templates.invitation).toEqual({ subject: "Old subject {{firstName}}", body: "Old text\n\n{{link}}", buttonLabel: "Start Assessment" });
    expect(loaded.templates.missing_video).toEqual(DEFAULT_TEMPLATES.missing_video);
  });

  it("refuse to save an invalid template or sender, and a template with another type's placeholder", async () => {
    dir = await mkdtemp(join(tmpdir(), "email-settings-"));
    const settings = createJsonFileSettingsRepository(dir);
    await expect(saveTemplate(settings, "invitation", { ...valid, body: "no link" })).rejects.toThrow(/link/);
    await expect(saveTemplate(settings, "invitation", { ...valid, body: "Hi {{role}}\n\n{{link}}" })).rejects.toThrow(/not available in this email/);
    await expect(saveSender(settings, { senderName: "", replyTo: "x" })).rejects.toThrow();
    await expect(saveEmailSettings(settings, { senderName: "Coding Assessment", replyTo: "a@b.co", templates: { invitation: { subject: "x", body: "no link" } } })).rejects.toThrow();
    expect(await settings.read("email")).toBeNull();
  });
});

describe("every visible text, the frame and the organisation", () => {
  let dir = "";
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const teammate = { name: "Max Mustermann", firstName: "Max", inviter: "Jordan", role: "Reviewer", link: "https://x.test/r/setup/1", linkHours: "48" };

  it("names the button with the template's own label, and gives a saved template without one the type's default", () => {
    const relabelled = { ...DEFAULT_EMAIL_SETTINGS, templates: { ...DEFAULT_EMAIL_SETTINGS.templates, invitation: { ...DEFAULT_TEMPLATES.invitation, buttonLabel: "Open my assessment" } } };
    const email = renderTypedEmail("invitation", relabelled, VALUES);
    expect(email.text).toContain("Open my assessment: https://x.test/c/1");
    expect(email.html).toContain(">Open my assessment</a>");
    expect(templateSchemaFor("re_record").parse({ subject: "x", body: "{{link}}" }).buttonLabel).toBe("Record walkthrough");
    expect(templateFieldProblems("invitation", { ...valid, buttonLabel: "Go {{firstName}}" }).buttonLabel).toEqual(["The button text takes no placeholders."]);
    expect(templateFieldProblems("invitation", { ...valid, buttonLabel: " " }).buttonLabel).toEqual(["Enter what the button says."]);
  });

  it("draws the Coding Assessment frame: the name, Inter, the blue button, the footer", () => {
    const { html } = renderTypedEmail("invitation", DEFAULT_EMAIL_SETTINGS, VALUES);
    expect(html).toContain('">Coding Assessment</span>');
    expect(html).toContain("font-family:Inter");
    expect(html).toContain('src:url(https://x.test/fonts/inter-latin.woff2) format("woff2")');
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).toContain("background:#2442d4");
    expect(html).not.toContain("#18181b");
    expect(html).toContain(">Sent by Coding Assessment</td>");
    expect(renderTypedEmail("invitation", DEFAULT_EMAIL_SETTINGS, { ...VALUES, link: "not a link" }).html).toContain(">Coding Assessment</span>");
  });

  it("fills {{company}} and {{contactEmail}} from Organisation, in the defaults and the footer, the address as a mailto", () => {
    const acme = { ...DEFAULT_EMAIL_SETTINGS, footer: "Sent with care by {{company}}", organisation: { companyName: "Acme", contactEmail: "hiring@acme.test" } };
    const email = renderTypedEmail("invitation", acme, VALUES);
    expect(email.subject).toBe("[Acme] Assessment invitation");
    expect(email.text).toBe("Hi Ada Lovelace,\n\nAcme would like you to do the Library Loans assessment by Oct 30, 2026 at 11:59 PM PT. Plan 30 minutes for the task and some extra time for a recorded video walkthrough.\n\nStart Assessment: https://x.test/c/1\n\nQuestions? Reach out to hiring@acme.test.\n\nSent with care by Acme\n");
    expect(email.html).toContain('href="mailto:hiring@acme.test"');
    expect(typedEmail("invitation", { ...acme, replyTo: "hiring@acme.test" }, "ada@example.com", VALUES).replyTo).toBe("hiring@acme.test");
    expect(renderTypedEmail("teammate_invitation", acme, teammate).subject).toBe("[Acme] Join the review team");
  });

  it("takes {{assessmentTitle}} and the older {{challengeTitle}} for the same title, offering only the new one", () => {
    expect(subjectText("{{assessmentTitle}} / {{challengeTitle}}", { challengeTitle: "Library Loans" })).toBe("Library Loans / Library Loans");
    expect(subjectText("{{challengeTitle}}", { assessmentTitle: "Library Loans" })).toBe("Library Loans");
    expect(templateFieldProblems("invitation", { ...valid, subject: "{{challengeTitle}} and {{assessmentTitle}}" })).toEqual({});
    expect(EMAIL_TYPE_INFO.invitation.placeholders).not.toContain("challengeTitle");
  });

  it("keeps the footer to one line with only {{company}}, and saves it with the sender", async () => {
    expect(senderFieldProblems({ senderName: "Coding Assessment", replyTo: "a@b.co", footer: "Sent by {{inviter}}" }).footer).toEqual([TEMPLATE_MESSAGES.unknown("inviter", ["company"])]);
    expect(senderFieldProblems({ senderName: "Coding Assessment", replyTo: "a@b.co", footer: "One\nTwo" }).footer).toEqual(["Keep it on one line."]);
    dir = await mkdtemp(join(tmpdir(), "email-settings-"));
    const settings = createJsonFileSettingsRepository(dir);
    await saveSender(settings, { senderName: "Coding Assessment", replyTo: "a@b.co", footer: "Coding Assessment GmbH, Munich" });
    expect((await loadEmailSettings(settings)).footer).toBe("Coding Assessment GmbH, Munich");
    expect(await settings.read("email")).not.toHaveProperty("organisation");
  });
});
