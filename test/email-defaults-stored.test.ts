/** Saves store only the edited texts, and a default an earlier version froze reads as today's. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES, FORMER_DEFAULTS } from "../lib/mail/email-defaults.ts";
import { loadEmailSettings, saveSender, saveTemplate } from "../lib/mail/email-settings.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import type { SettingsRepository } from "../lib/settings/repository.ts";

const SENDER = { senderName: "Coding Assessment Hiring", footer: "Sent by {{company}}" };
const EDITED = { subject: "{{firstName}}, your {{assessmentTitle}}", body: "Hi {{firstName}}\n\n{{link}}", buttonLabel: "Begin" };

describe("stored email templates", () => {
  let dir: string;
  let settings: SettingsRepository;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "email-defaults-"));
    settings = createJsonFileSettingsRepository(dir);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("a Sender save stores no template, so every email keeps following the defaults", async () => {
    await saveSender(settings, SENDER);
    expect(await settings.read("email")).toEqual({ ...SENDER, templates: {} });
    expect((await loadEmailSettings(settings)).templates.invitation).toEqual(DEFAULT_TEMPLATES.invitation);
  });

  it("stores an edited template as written, and none once it is back at the default", async () => {
    await saveTemplate(settings, "invitation", EDITED);
    expect((await loadEmailSettings(settings)).templates.invitation).toEqual(EDITED);
    await saveTemplate(settings, "invitation", DEFAULT_TEMPLATES.invitation);
    expect(await settings.read("email")).toMatchObject({ templates: {} });
  });

  it("reads a default an earlier version froze as today's default, and keeps what the owner wrote", async () => {
    const frozen = Object.fromEntries(Object.entries(FORMER_DEFAULTS).map(([type, olds]) => [type, { ...olds[olds.length - 1], buttonLabel: DEFAULT_TEMPLATES[type as keyof typeof DEFAULT_TEMPLATES].buttonLabel }]));
    await settings.write("email", { ...SENDER, templates: { ...frozen, re_record: EDITED_RE_RECORD } });
    const { templates } = await loadEmailSettings(settings);
    expect(templates.invitation).toEqual(DEFAULT_TEMPLATES.invitation);
    expect(templates.invitation.body).toContain("Plan {{timeLimit}} for the task and some extra time for a recorded video walkthrough.");
    expect(templates.teammate_invitation).toEqual(DEFAULT_TEMPLATES.teammate_invitation);
    expect(templates.re_record).toEqual(EDITED_RE_RECORD);
  });

  it("reads the invitation the first Emails version stored, without a button, as today's default too", async () => {
    await settings.write("email", { ...SENDER, templates: { invitation: FORMER_DEFAULTS.invitation[0] } });
    expect((await loadEmailSettings(settings)).templates.invitation).toEqual(DEFAULT_TEMPLATES.invitation);
  });
});

const EDITED_RE_RECORD = { subject: "One more take, {{firstName}}", body: "Please record again by {{deadline}}.\n\n{{link}}", buttonLabel: "Record walkthrough" };
