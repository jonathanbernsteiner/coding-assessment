/**
 * The owner's email settings: the sender (name, footer) and every text of each email
 * type, in one settings document ("email"), plus the company name and candidate contact from
 * Settings > Organisation, which fill {{company}} and {{contactEmail}}. Every sender in the code reads
 * its email from here, so what Settings > Emails shows is what goes out; anything missing or broken
 * falls back to the defaults. A save reads strictly instead: it refuses rather than write defaults over
 * the templates it could not read.
 */
import { z } from "zod";
import { logError } from "../log.ts";
import { DEFAULT_ORGANISATION, loadOrganisation, type OrganisationSettings } from "../settings/organisation.ts";
import { readForSave } from "../settings/read-for-save.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import { DEFAULT_SENDER, DEFAULT_TEMPLATES, FORMER_DEFAULTS } from "./email-defaults.ts";
import { type SenderSettings, senderSchema, templateSchemaFor } from "./email-settings-schema.ts";
import { EMAIL_TYPES, type EmailTemplate, type EmailType } from "./email-types.ts";

/** What the emails say about the company; read from Settings > Organisation, never stored with the emails. */
export type EmailOrganisation = Pick<OrganisationSettings, "companyName" | "contactEmail">;

/** The stored part: sender name, footer and the templates. */
export interface StoredEmailSettings extends SenderSettings {
  readonly templates: Readonly<Record<EmailType, EmailTemplate>>;
}

export interface EmailSettings extends StoredEmailSettings {
  /** Where answers land: always Settings > Organisation's candidate contact. */
  readonly replyTo: string;
  readonly organisation: EmailOrganisation;
}

const organisationFacts = ({ companyName, contactEmail }: EmailOrganisation): EmailOrganisation => ({ companyName, contactEmail });

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = { ...DEFAULT_SENDER, replyTo: DEFAULT_ORGANISATION.contactEmail, templates: DEFAULT_TEMPLATES, organisation: organisationFacts(DEFAULT_ORGANISATION) };

const EMAIL_KEY = "email";

const templateEntries = EMAIL_TYPES.map((type) => [type, templateSchemaFor(type).optional()] as const);
const storedSchema = senderSchema.extend({ templates: z.object(Object.fromEntries(templateEntries)) });
/** An older version of the document: the sender and the invitation's subject and text at the top level. */
const legacySchema = senderSchema.extend({ subject: z.string(), body: z.string() });

type Templates = StoredEmailSettings["templates"];

const isSameTemplate = (a: EmailTemplate, b: EmailTemplate) => a.subject === b.subject && a.body === b.body && a.buttonLabel === b.buttonLabel;

const isFormerDefault = (type: EmailType, template: EmailTemplate) =>
  template.buttonLabel === DEFAULT_TEMPLATES[type].buttonLabel && FORMER_DEFAULTS[type].some((old) => old.subject === template.subject && old.body === template.body);

/** Every type present. */
function templatesOf(stored: Readonly<Partial<Record<EmailType, EmailTemplate>>>): Templates {
  const templateOf = (type: EmailType) => {
    const template = stored[type];
    return template === undefined || isFormerDefault(type, template) ? DEFAULT_TEMPLATES[type] : template;
  };
  return Object.fromEntries(EMAIL_TYPES.map((type) => [type, templateOf(type)])) as Record<EmailType, EmailTemplate>;
}

/** One equal to today's default is not stored, so it follows a later default. */
const changedTemplates = (templates: Templates): Partial<Templates> =>
  Object.fromEntries(EMAIL_TYPES.filter((type) => !isSameTemplate(templates[type], DEFAULT_TEMPLATES[type])).map((type) => [type, templates[type]]));

const senderOf = ({ senderName, footer }: SenderSettings): SenderSettings => ({ senderName, footer });

function storedOf(stored: unknown): StoredEmailSettings | null {
  const current = storedSchema.safeParse(stored);
  if (current.success) return { ...senderOf(current.data), templates: templatesOf(current.data.templates as Partial<Record<EmailType, EmailTemplate>>) };
  const legacy = legacySchema.safeParse(stored);
  if (!legacy.success) return null;
  const invitation = templateSchemaFor("invitation").safeParse({ subject: legacy.data.subject, body: legacy.data.body });
  return { ...senderOf(legacy.data), templates: templatesOf(invitation.success ? { invitation: invitation.data } : {}) };
}

interface LoadedStored {
  readonly stored: StoredEmailSettings;
  /** False when the defaults stand in for a document that could not be read or parsed. */
  readonly isIntact: boolean;
}

/** The saved email document, or the defaults; a broken or unreadable one is logged and the defaults are used, so emails still go out. */
async function loadStored(settings: SettingsRepository): Promise<LoadedStored> {
  try {
    const stored = await settings.read(EMAIL_KEY);
    if (stored === null) return { stored: DEFAULT_EMAIL_SETTINGS, isIntact: true };
    const parsed = storedOf(stored);
    if (parsed !== null) return { stored: parsed, isIntact: true };
    logError("Stored email settings are invalid; using the defaults", stored);
  } catch (error: unknown) {
    logError("Read the email settings; using the defaults", error);
  }
  return { stored: DEFAULT_EMAIL_SETTINGS, isIntact: false };
}

const withOrganisation = (stored: StoredEmailSettings, organisation: EmailOrganisation): EmailSettings => ({
  ...senderOf(stored),
  replyTo: organisation.contactEmail,
  templates: stored.templates,
  organisation: organisationFacts(organisation),
});

/** Settings > Emails: the settings, and whether they are the saved ones (false: defaults stand in for what could not be read). */
export async function loadEmailSettingsForPage(settings: SettingsRepository): Promise<{ readonly settings: EmailSettings; readonly isIntact: boolean }> {
  const [loaded, organisation] = await Promise.all([loadStored(settings), loadOrganisation(settings)]);
  return { settings: withOrganisation(loaded.stored, organisation), isIntact: loaded.isIntact };
}

/** The saved settings (or the defaults) with the organisation's name and contact address, which is every email's reply-to. */
export async function loadEmailSettings(settings: SettingsRepository): Promise<EmailSettings> {
  return (await loadEmailSettingsForPage(settings)).settings;
}

/** What a save builds on: the stored document exactly, or the defaults only when nothing was saved; refuses when it cannot be read (lib/settings/read-for-save.ts). */
async function currentForSave(settings: SettingsRepository): Promise<EmailSettings> {
  const [stored, organisation] = await Promise.all([readForSave(settings, EMAIL_KEY, storedOf, DEFAULT_EMAIL_SETTINGS), loadOrganisation(settings)]);
  return withOrganisation(stored, organisation);
}

/** Writes the stored part only (never the organisation's facts), the templates only where they differ from the default; the last save wins. */
async function store(settings: SettingsRepository, next: EmailSettings): Promise<EmailSettings> {
  await settings.write(EMAIL_KEY, { ...senderOf(next), templates: changedTemplates(next.templates) });
  return next;
}

/** Checks and saves the sender and footer; throws the zod error for invalid input, a SettingsInputError when the stored document cannot be read. The templates stay. */
export async function saveSender(settings: SettingsRepository, input: unknown): Promise<EmailSettings> {
  const valid = senderSchema.parse(input);
  const current = await currentForSave(settings);
  return store(settings, { ...current, ...senderOf(valid) });
}

/** Checks and saves one email type's texts; throws the zod error for invalid input, a SettingsInputError when the stored document cannot be read. The rest stays. */
export async function saveTemplate(settings: SettingsRepository, type: EmailType, input: unknown): Promise<EmailSettings> {
  const valid = templateSchemaFor(type).parse(input);
  const current = await currentForSave(settings);
  return store(settings, { ...current, templates: { ...current.templates, [type]: valid } });
}

/** Saves the whole stored document at once (tests and scripts); the page saves one form at a time. */
export async function saveEmailSettings(settings: SettingsRepository, input: unknown): Promise<EmailSettings> {
  const parsed = storedOf(input);
  if (parsed === null) throw new Error("Email settings do not have the stored shape");
  await settings.write(EMAIL_KEY, { ...senderOf(parsed), templates: changedTemplates(parsed.templates) });
  return withOrganisation(parsed, await loadOrganisation(settings));
}
