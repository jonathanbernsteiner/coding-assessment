/**
 * Settings > Organisation: the company's name, the address candidates write to, and how long
 * walkthrough recordings are kept. One settings document ("organisation"). Pages and emails read it
 * leniently: anything missing or broken falls back to the defaults (the values that were fixed in the
 * code before Oct 26), so they always have a value. The retention job reads it strictly: it deletes
 * recordings, so a guess is never good enough.
 */
import { z } from "zod";
import { logError } from "../log.ts";
import { DEFAULT_ORGANISATION, type Organisation, RETENTION_MONTH_CHOICES } from "./organisation-defaults.ts";
import type { SettingsRepository } from "./repository.ts";

export { DEFAULT_ORGANISATION, RETENTION_MONTH_CHOICES, type RetentionMonths, retentionLabel } from "./organisation-defaults.ts";

const ORGANISATION_KEY = "organisation";

export const MAX_COMPANY_NAME_LENGTH = 80;
/** One line, no control characters: it goes into subjects and page titles. */
const COMPANY_NAME_PATTERN = /^[^\p{Cc}]*$/u;

export const ORGANISATION_MESSAGES = {
  companyName: "Enter the company name candidates see.",
  companyNameChars: "Keep the company name on one line.",
  tooLong: `Keep it under ${MAX_COMPANY_NAME_LENGTH} characters.`,
  contactEmail: "Enter a valid email address.",
  retention: "Choose how long recordings are kept.",
} as const;

const retentionSchema = z.literal(RETENTION_MONTH_CHOICES, ORGANISATION_MESSAGES.retention).nullable();

export const organisationSchema = z.object({
  companyName: z
    .string(ORGANISATION_MESSAGES.companyName)
    .trim()
    .min(1, ORGANISATION_MESSAGES.companyName)
    .max(MAX_COMPANY_NAME_LENGTH, ORGANISATION_MESSAGES.tooLong)
    .regex(COMPANY_NAME_PATTERN, ORGANISATION_MESSAGES.companyNameChars),
  contactEmail: z.string(ORGANISATION_MESSAGES.contactEmail).trim().toLowerCase().pipe(z.email(ORGANISATION_MESSAGES.contactEmail)),
  /** Months after recording that walkthrough videos are deleted; null: kept. */
  retentionMonths: retentionSchema,
});
export type OrganisationSettings = Organisation;
export type OrganisationField = keyof OrganisationSettings;

/** Each field on its own: a stored document with one bad field keeps the others. */
function organisationOf(stored: unknown): OrganisationSettings {
  const record = typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};
  const field = <K extends OrganisationField>(key: K): OrganisationSettings[K] => {
    const parsed = organisationSchema.shape[key].safeParse(record[key]);
    return parsed.success ? (parsed.data as OrganisationSettings[K]) : DEFAULT_ORGANISATION[key];
  };
  return { companyName: field("companyName"), contactEmail: field("contactEmail"), retentionMonths: field("retentionMonths") };
}

/** What a page shows: the values, and whether they are the saved ones (false: the store or a field could not be read, so defaults stand in). */
export interface LoadedOrganisation {
  readonly organisation: OrganisationSettings;
  readonly isIntact: boolean;
}

/** The saved settings, a broken field or an unreadable store replaced by the defaults (logged), and whether that happened. */
export async function loadOrganisationForPage(settings: SettingsRepository): Promise<LoadedOrganisation> {
  try {
    const stored = await settings.read(ORGANISATION_KEY);
    if (stored === null) return { organisation: DEFAULT_ORGANISATION, isIntact: true };
    const parsed = organisationSchema.safeParse(stored);
    if (parsed.success) return { organisation: parsed.data, isIntact: true };
    logError("Stored organisation settings are invalid; the broken fields use the defaults", parsed.error);
    return { organisation: organisationOf(stored), isIntact: false };
  } catch (error: unknown) {
    logError("Read the organisation settings; using the defaults", error);
    return { organisation: DEFAULT_ORGANISATION, isIntact: false };
  }
}

/** The saved settings, or the defaults: candidate pages and emails always have a value. */
export async function loadOrganisation(settings: SettingsRepository): Promise<OrganisationSettings> {
  return (await loadOrganisationForPage(settings)).organisation;
}

/**
 * The saved settings exactly as stored, the defaults only when nothing was ever saved. Throws when the
 * store cannot be read or any field is invalid: for the retention job, which must never delete on a guess.
 */
export async function readOrganisationStrictly(settings: SettingsRepository): Promise<OrganisationSettings> {
  const stored = await settings.read(ORGANISATION_KEY);
  if (stored === null) return DEFAULT_ORGANISATION;
  const parsed = organisationSchema.safeParse(stored);
  if (!parsed.success) throw new Error(`The stored organisation settings are invalid: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

/** Checks and saves the whole document; throws the zod error for invalid input. */
export async function saveOrganisation(settings: SettingsRepository, input: unknown): Promise<OrganisationSettings> {
  const valid = organisationSchema.parse(input);
  await settings.write(ORGANISATION_KEY, valid);
  return valid;
}

/** Every problem of the form, by field: what the page shows under each row. */
export function organisationFieldProblems(input: unknown): Readonly<Partial<Record<OrganisationField, readonly string[]>>> {
  const parsed = organisationSchema.safeParse(input);
  return parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
}
