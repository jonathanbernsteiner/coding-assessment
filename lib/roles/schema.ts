/**
 * What a role record holds: the seed shape of challenges/roles.json (id, title, team, locations,
 * employment type), the stored record (seed plus isOpen, timestamps and a version) and the forms
 * the New role dialog and the Settings tab send. Pure, no Node imports.
 *
 * Locations: `locations` holds every
 * pick; `location` keeps the first, so code that reads only
 * `location`, still shows something true. A record from before has only `location` and reads as one pick.
 */
import { z } from "zod";
import { ROLE_FORM_MESSAGES } from "./texts.ts";

/** The role page's path segment: lower case letters, digits and single dashes, starting with a letter. */
export const ROLE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const MAX_ROLE_ID_LENGTH = 60;
export const MAX_ROLE_LABEL_LENGTH = 80;
/** More places than this is not one open job any more. */
const MAX_ROLE_LOCATIONS = 8;

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "intern", "contract"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const roleIdSchema = z.string().max(MAX_ROLE_ID_LENGTH).regex(ROLE_ID_PATTERN, "A role id is lower case letters, digits and single dashes, starting with a letter");

const label = z.string().trim().min(1).max(MAX_ROLE_LABEL_LENGTH);
const isoDate = z.iso.datetime();

/** The same place twice, in any letter case. */
const hasNoRepeats = (values: readonly string[]) => new Set(values.map((value) => value.trim().toLowerCase())).size === values.length;

/** A record or seed written before there were several locations: its one `location` becomes the list; `location` follows the first pick. */
function withLocations(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  const record = raw as Record<string, unknown>;
  if (Array.isArray(record.locations)) return { ...record, location: record.locations[0] ?? record.location };
  return typeof record.location === "string" ? { ...record, locations: [record.location] } : record;
}

const seedShape = {
  id: roleIdSchema,
  /** Must equal the `role` of each of its challenges. */
  title: label,
  team: label,
  /** The first of `locations`, for readers that know one place only. */
  location: label,
  locations: z.array(label).min(1).max(MAX_ROLE_LOCATIONS).refine(hasNoRepeats, "A location is listed twice"),
  employmentType: z.enum(EMPLOYMENT_TYPES),
};

/** The seed: one entry of challenges/roles.json. */
export const roleSeedSchema = z.preprocess(withLocations, z.object(seedShape).strict());

/** The stored record: the seed plus whether it still takes candidates, when it was made and saved, and its version. */
export const roleSchema = z.preprocess(
  withLocations,
  z
    .object({
      ...seedShape,
      /** False once marked as filled: no new invites until reopened. */
      isOpen: z.boolean(),
      createdAt: isoDate,
      updatedAt: isoDate,
      /** Raised by one per save and compared on save, like a challenge's. */
      version: z.number().int().positive(),
    })
    .strict(),
);
export type Role = Readonly<z.infer<typeof roleSchema>>;

const titleInput = z.string(ROLE_FORM_MESSAGES.title).trim().min(1, ROLE_FORM_MESSAGES.title).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.titleLength);

/** The length message for a title as it is typed (an empty title is only refused on submit), or null while it fits. */
export function roleTitleLengthIssue(title: string): string | null {
  return title.trim().length > MAX_ROLE_LABEL_LENGTH ? ROLE_FORM_MESSAGES.titleLength : null;
}
const teamInput = z.string(ROLE_FORM_MESSAGES.team).trim().min(1, ROLE_FORM_MESSAGES.team).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.team);
const locationInput = z.string(ROLE_FORM_MESSAGES.location).trim().min(1, ROLE_FORM_MESSAGES.location).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.locationLength);
const locationsInput = z
  .array(locationInput, ROLE_FORM_MESSAGES.location)
  .min(1, ROLE_FORM_MESSAGES.location)
  .max(MAX_ROLE_LOCATIONS, ROLE_FORM_MESSAGES.tooManyLocations(MAX_ROLE_LOCATIONS))
  .refine(hasNoRepeats, ROLE_FORM_MESSAGES.locationTwice);

/** What New role and the Details card send: checked at the boundary with the messages the forms show. A team or location may be new: typed in the picker. */
export const roleFormSchema = z
  .object({
    title: titleInput,
    team: teamInput,
    locations: locationsInput,
    employmentType: z.enum(EMPLOYMENT_TYPES, ROLE_FORM_MESSAGES.employmentType),
  })
  .strict();
export type RoleForm = z.infer<typeof roleFormSchema>;

/** The version a form was filled from: a save is refused when someone saved in between. */
export const roleVersionSchema = z.number(ROLE_FORM_MESSAGES.savedMeanwhile).int(ROLE_FORM_MESSAGES.savedMeanwhile).positive(ROLE_FORM_MESSAGES.savedMeanwhile);
