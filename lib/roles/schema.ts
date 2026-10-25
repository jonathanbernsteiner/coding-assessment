/**
 * What a role record holds: the seed shape of challenges/roles.json (id, title, team, location,
 * employment type), the stored record (seed plus isOpen, timestamps and a version) and the forms
 * the New role dialog and the Settings tab send. Pure, no Node imports.
 */
import { z } from "zod";
import { ROLE_FORM_MESSAGES } from "./texts.ts";

/** The role page's path segment: lower case letters, digits and single dashes, starting with a letter. */
export const ROLE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const MAX_ROLE_ID_LENGTH = 60;
export const MAX_ROLE_LABEL_LENGTH = 80;

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "intern", "contract"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const roleIdSchema = z.string().max(MAX_ROLE_ID_LENGTH).regex(ROLE_ID_PATTERN, "A role id is lower case letters, digits and single dashes, starting with a letter");

const label = z.string().trim().min(1).max(MAX_ROLE_LABEL_LENGTH);
const isoDate = z.iso.datetime();

/** The seed: one entry of challenges/roles.json. */
export const roleSeedSchema = z
  .object({
    id: roleIdSchema,
    /** Must equal the `role` of each of its challenges. */
    title: label,
    team: label,
    location: label,
    employmentType: z.enum(EMPLOYMENT_TYPES),
  })
  .strict();
export type RoleSeed = Readonly<z.infer<typeof roleSeedSchema>>;

/** The stored record: the seed plus whether it still takes candidates, when it was made and saved, and its version. */
export const roleSchema = roleSeedSchema
  .extend({
    isOpen: z.boolean(),
    createdAt: isoDate,
    updatedAt: isoDate,
    /** Raised by one per save and compared on save, like a challenge's. */
    version: z.number().int().positive(),
  })
  .strict();
export type Role = Readonly<z.infer<typeof roleSchema>>;

const titleInput = z.string(ROLE_FORM_MESSAGES.title).trim().min(1, ROLE_FORM_MESSAGES.title).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.titleLength);

/** The length message for a title as it is typed (an empty title is only refused on submit), or null while it fits. */
export function roleTitleLengthIssue(title: string): string | null {
  return title.trim().length > MAX_ROLE_LABEL_LENGTH ? ROLE_FORM_MESSAGES.titleLength : null;
}
const teamInput = z.string(ROLE_FORM_MESSAGES.team).trim().min(1, ROLE_FORM_MESSAGES.team).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.team);
const locationInput = z.string(ROLE_FORM_MESSAGES.location).trim().min(1, ROLE_FORM_MESSAGES.location).max(MAX_ROLE_LABEL_LENGTH, ROLE_FORM_MESSAGES.location);

/** What New role and the Details card send: checked at the boundary with the messages the forms show. */
export const roleFormSchema = z
  .object({
    title: titleInput,
    team: teamInput,
    location: locationInput,
    employmentType: z.enum(EMPLOYMENT_TYPES, ROLE_FORM_MESSAGES.employmentType),
  })
  .strict();
export type RoleForm = z.infer<typeof roleFormSchema>;

/** The version a form was filled from: a save is refused when someone saved in between. */
export const roleVersionSchema = z.number(ROLE_FORM_MESSAGES.savedMeanwhile).int(ROLE_FORM_MESSAGES.savedMeanwhile).positive(ROLE_FORM_MESSAGES.savedMeanwhile);
