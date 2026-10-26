import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Invite } from "../lib/invite/schema.ts";
import { saveSender, saveTemplate } from "../lib/mail/email-settings.ts";
import { notificationFormSchema, readNotificationSettingsForSave, saveNotificationSettings, withForm } from "../lib/notifications/settings.ts";
import { SettingsInputError } from "../lib/settings/errors.ts";
import { SETTINGS_READ_MESSAGES } from "../lib/settings/texts.ts";
import { bootWorkspace, recordWalkthroughEvent, storeRecordingChunk, submitAssessment } from "../lib/services/index.ts";
import { runRecordingRetention } from "../lib/services/retention.ts";
import { createJsonFileSettingsRepository } from "../lib/settings/json-file-repository.ts";
import { loadOrganisationForPage, saveOrganisation } from "../lib/settings/organisation.ts";
import type { SettingsRepository } from "../lib/settings/repository.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { startTakeEvent } from "./walkthrough-helpers.ts";

const YEAR_MS = 366 * 24 * 60 * 60 * 1_000;
const CHUNK = Buffer.from("webm bytes");

/** The same store, except reading `key` fails as a dropped database connection would. */
function unreadable(settings: SettingsRepository, key: string): SettingsRepository {
  return {
    read: async (asked) => {
      if (asked === key) throw new Error("connection reset");
      return settings.read(asked);
    },
    write: (asked, data) => settings.write(asked, data),
  };
}

describe("recording retention reads Settings > Organisation strictly", () => {
  let ctx: TestContext;
  afterEach(() => ctx.cleanup());

  /** A walkthrough recorded a year ago, with one chunk stored. */
  async function oldRecording(): Promise<Invite> {
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    await submitAssessment(ctx.deps, invite.token, "candidate");
    await recordWalkthroughEvent(ctx.deps, invite.token, startTakeEvent(0));
    await storeRecordingChunk(ctx.deps, invite.token, { take: 1, track: "screen", seq: 0 }, CHUNK);
    ctx.clock.advance(YEAR_MS);
    return invite;
  }

  it("deletes nothing when the store cannot be read, though the owner chose Keep", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    await saveOrganisation(settings, { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: null });
    const { token } = await oldRecording();
    await expect(runRecordingRetention(ctx.deps, unreadable(settings, "organisation"))).rejects.toThrow(/no recording was deleted/);
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    expect((await loadOrganisationForPage(unreadable(settings, "organisation"))).isIntact).toBe(false);
  });

  it("deletes nothing when the stored retention is not a choice", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    await settings.write("organisation", { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: "keep" });
    const { token } = await oldRecording();
    await expect(runRecordingRetention(ctx.deps, settings)).rejects.toThrow(/no recording was deleted/);
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    expect(await loadOrganisationForPage(settings)).toMatchObject({ isIntact: false, organisation: { companyName: "Coding Assessment", retentionMonths: 6 } });
  });

  it("keeps recordings with Keep and deletes them after the default six months when nothing was saved", async () => {
    ctx = await createTestContext();
    const settings = createJsonFileSettingsRepository(ctx.dataDir);
    const { token } = await oldRecording();
    await saveOrganisation(settings, { companyName: "Coding Assessment", contactEmail: "hiring@example.org", retentionMonths: null });
    expect(await runRecordingRetention(ctx.deps, settings)).toEqual({ checked: 1, deleted: 0, failed: 0 });
    expect(await ctx.deps.recordings.listChunks(token)).toHaveLength(1);
    const fresh = createJsonFileSettingsRepository(`${ctx.dataDir}/never-saved`);
    expect(await loadOrganisationForPage(fresh)).toMatchObject({ isIntact: true });
    expect(await runRecordingRetention(ctx.deps, fresh)).toEqual({ checked: 1, deleted: 1, failed: 0 });
    expect(await ctx.deps.recordings.listChunks(token)).toEqual([]);
  });
});

describe("a partial settings save builds only on what it could read", () => {
  let dir = "";
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const INVITATION = { subject: "{{firstName}}, your invite", body: "Hi {{firstName}}\n\n{{link}}" };
  const REFUSED = { name: "SettingsInputError", message: SETTINGS_READ_MESSAGES.refusedSave };

  it("refuses an email save when the stored document is broken or unreadable, and leaves the other templates alone", async () => {
    dir = await mkdtemp(join(tmpdir(), "strict-email-"));
    const settings = createJsonFileSettingsRepository(dir);
    await saveTemplate(settings, "re_record", { subject: "Again, {{firstName}}", body: "By {{deadline}}\n\n{{link}}" });
    await expect(saveTemplate(unreadable(settings, "email"), "invitation", INVITATION)).rejects.toMatchObject(REFUSED);
    await expect(saveSender(unreadable(settings, "email"), { senderName: "Coding Assessment Hiring" })).rejects.toBeInstanceOf(SettingsInputError);
    const broken = { senderName: "Coding Assessment", templates: { re_record: { subject: "x", body: "no link" } } };
    await settings.write("email", broken);
    await expect(saveTemplate(settings, "invitation", INVITATION)).rejects.toMatchObject(REFUSED);
    await expect(saveSender(settings, { senderName: "Coding Assessment Hiring" })).rejects.toMatchObject(REFUSED);
    expect(await settings.read("email")).toEqual(broken);
  });

  it("saves on top of the stored document when it reads, and on the defaults only when nothing was saved", async () => {
    dir = await mkdtemp(join(tmpdir(), "strict-email-"));
    const settings = createJsonFileSettingsRepository(dir);
    await saveTemplate(settings, "invitation", INVITATION);
    expect((await saveSender(settings, { senderName: "Coding Assessment Hiring" })).templates.invitation).toMatchObject(INVITATION);
  });

  it("refuses a notifications save that would drop the webhook it could not read", async () => {
    dir = await mkdtemp(join(tmpdir(), "strict-notifications-"));
    const settings = createJsonFileSettingsRepository(dir);
    const stored = { events: { submitted: true, walkthroughDone: false }, recipients: ["ada@example.org"], slack: { sealed: "sealed-webhook", hint: "…XYZ1" }, extra: "from a newer version" };
    expect(await readNotificationSettingsForSave(settings)).toMatchObject({ slack: null });
    await settings.write("notifications", { ...stored, recipients: "ada@example.org" });
    await expect(readNotificationSettingsForSave(settings)).rejects.toMatchObject(REFUSED);
    await expect(readNotificationSettingsForSave(unreadable(settings, "notifications"))).rejects.toMatchObject(REFUSED);
    await settings.write("notifications", stored);
    const form = notificationFormSchema.parse({ submitted: false, walkthroughDone: true, recipients: [], slackWebhook: "" });
    const saved = await saveNotificationSettings(settings, withForm(await readNotificationSettingsForSave(settings), form, [], null));
    expect(saved.slack).toEqual(stored.slack);
  });
});
