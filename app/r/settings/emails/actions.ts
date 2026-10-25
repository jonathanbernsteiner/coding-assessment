"use server";

import { z } from "zod";
import { createMailer } from "../../../../lib/mail/create-mailer.ts";
import { type FieldProblems, type SenderField, senderSchema, type TemplateField, templateSchemaFor } from "../../../../lib/mail/email-settings-schema.ts";
import { type EmailSettings, loadEmailSettings, saveSender, saveTemplate } from "../../../../lib/mail/email-settings.ts";
import { EMAIL_TYPES } from "../../../../lib/mail/email-types.ts";
import { mailStatusOf } from "../../../../lib/mail/mail-status.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { sendTestEmail, type TestEmailOutcome } from "../../../../lib/mail/test-email.ts";
import { currentActor } from "../../../../lib/server/reviewer-session.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { guardedSettings } from "../../../../lib/server/settings-action.ts";
import { loadSamples } from "./load.ts";

const FIX_FIELDS = "Fix the marked fields, then save.";
const UNKNOWN_TYPE = "This email type does not exist. Reload the page.";

const typeSchema = z.enum(EMAIL_TYPES);

export type SaveSenderResult = { readonly ok: true; readonly settings: EmailSettings } | { readonly ok: false; readonly message: string; readonly problems?: FieldProblems<SenderField> };
export type SaveTemplateResult = { readonly ok: true; readonly settings: EmailSettings } | { readonly ok: false; readonly message: string; readonly problems?: FieldProblems<TemplateField> };
export type TestEmailResult = { readonly ok: true; readonly result: TestEmailOutcome } | { readonly ok: false; readonly message: string };

/** Save on the Sender card: checked again here, then used by every email from now on. */
export async function saveSenderAction(input: unknown): Promise<SaveSenderResult> {
  const parsed = senderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FIX_FIELDS, problems: z.flattenError(parsed.error).fieldErrors };
  return guardedSettings("Save the email sender", async () => ({ ok: true, settings: await saveSender(settingsRepository(), parsed.data) }) as const);
}

/** Save on one template card: checked again here against the type's placeholders, then stored. */
export async function saveTemplateAction(rawType: unknown, input: unknown): Promise<SaveTemplateResult> {
  const type = typeSchema.safeParse(rawType);
  if (!type.success) return { ok: false, message: UNKNOWN_TYPE };
  const parsed = templateSchemaFor(type.data).safeParse(input);
  if (!parsed.success) return { ok: false, message: FIX_FIELDS, problems: z.flattenError(parsed.error).fieldErrors };
  return guardedSettings(`Save the ${type.data} email`, async () => ({ ok: true, settings: await saveTemplate(settingsRepository(), type.data, parsed.data) }) as const);
}

/** The logged-in member's address; null for the shared password. */
async function ownAddress(): Promise<string | null> {
  const actor = await currentActor();
  return actor !== null && actor.kind === "member" ? actor.member.email : null;
}

/** "Send a test to me": or the rendered email with why it did not go out. */
export async function sendTestEmailAction(rawType: unknown, input: unknown): Promise<TestEmailResult> {
  const type = typeSchema.safeParse(rawType);
  if (!type.success) return { ok: false, message: UNKNOWN_TYPE };
  const parsed = templateSchemaFor(type.data).safeParse(input);
  if (!parsed.success) return { ok: false, message: FIX_FIELDS };
  return guardedSettings(`Send a ${type.data} test email`, async () => {
    const setup = mailSetup();
    const [settings, samples, to] = await Promise.all([loadEmailSettings(settingsRepository()), loadSamples(), ownAddress()]);
    const result = await sendTestEmail({ mailer: createMailer(setup), status: mailStatusOf(setup) }, { type: type.data, template: parsed.data, sample: samples[type.data], settings, to });
    return { ok: true, result } as const;
  });
}

