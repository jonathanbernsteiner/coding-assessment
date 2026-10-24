/** The company forms, validated at the boundary with the messages the dialogs show. */
import { z } from "zod";
import { DEFAULT_CHALLENGE_ID } from "../challenges/registry.ts";
import { CHALLENGE_ID_PATTERN } from "../challenges/schema.ts";
import { inviteSchema, MAX_EXTENSION_DAYS, MAX_EXTENSION_REASON_LENGTH, MIN_EXTENSION_DAYS } from "../invite/schema.ts";

const DEFAULT_MAX_NAME_LENGTH = 200;
const MAX_NAME_LENGTH = inviteSchema.shape.name.maxLength ?? DEFAULT_MAX_NAME_LENGTH;
const NAME_MESSAGE = "Enter the candidate's name.";
const EMAIL_MESSAGE = "Enter a valid email address.";
const DAYS_MESSAGE = `Extra days must be ${MIN_EXTENSION_DAYS} to ${MAX_EXTENSION_DAYS}.`;
const REASON_MESSAGE = "Give a reason for the extension.";
export const CHALLENGE_MESSAGE = "Choose an assessment from the list.";

/** Invite Candidate: the email is stored trimmed and lower case, like every invite's. No challenge means the default. */
export const inviteFormSchema = z.object({
  name: z.string(NAME_MESSAGE).trim().min(1, NAME_MESSAGE).max(MAX_NAME_LENGTH, "That name is too long."),
  email: z.string(EMAIL_MESSAGE).trim().toLowerCase().pipe(z.email(EMAIL_MESSAGE)),
  // Well formed here; whether the challenge exists is the catalog's call (challenges are uploaded in the app).
  challengeId: z.string(CHALLENGE_MESSAGE).regex(CHALLENGE_ID_PATTERN, CHALLENGE_MESSAGE).default(DEFAULT_CHALLENGE_ID),
});
export type InviteForm = z.infer<typeof inviteFormSchema>;

/** Extend deadline: extra days, a reason, and whether to email the candidate the new date. */
export const extendFormSchema = z.object({
  days: z.coerce.number(DAYS_MESSAGE).int(DAYS_MESSAGE).min(MIN_EXTENSION_DAYS, DAYS_MESSAGE).max(MAX_EXTENSION_DAYS, DAYS_MESSAGE),
  reason: z.string(REASON_MESSAGE).trim().min(1, REASON_MESSAGE).max(MAX_EXTENSION_REASON_LENGTH, `Keep the reason under ${MAX_EXTENSION_REASON_LENGTH} characters.`),
  notify: z.boolean(),
});
export type ExtendForm = z.infer<typeof extendFormSchema>;

/** The first problem of a failed parse, as the dialog shows it. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
