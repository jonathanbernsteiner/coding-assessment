/** The company forms, validated at the boundary with the messages the dialogs show. */
import { z } from "zod";
import { DEFAULT_CHALLENGE_ID } from "../challenges/registry.ts";
import { CHALLENGE_ID_PATTERN } from "../challenges/schema.ts";
import {
  inviteSchema,
  inviteTokenSchema,
  MAX_EXTENSION_DAYS,
  MAX_EXTENSION_REASON_LENGTH,
  MAX_REOPEN_DAYS,
  MAX_REOPEN_REASON_LENGTH,
  MAX_SECTION_LENGTH,
  MAX_WITHDRAW_REASON_LENGTH,
  MIN_EXTENSION_DAYS,
  MIN_REOPEN_DAYS,
  REOPEN_KINDS,
} from "../invite/schema.ts";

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

const REOPEN_DAYS_MESSAGE = `Days to record must be ${MIN_REOPEN_DAYS} to ${MAX_REOPEN_DAYS}.`;
const REOPEN_REASON_MESSAGE = "Give a reason for reopening the walkthrough.";
const WITHDRAW_REASON_MESSAGE = "Give a reason for the withdrawal.";
const SECTION_MESSAGE = `Keep the section under ${MAX_SECTION_LENGTH} characters.`;
const SHEET_MESSAGE = "Paste or choose a CSV or TSV with a header row.";
const MAX_SHEET_LENGTH = 200_000;
const MAX_TOKENS = 500;

/** Record the walkthrough again and Ask for the missing video: the window in days, a reason, and whether to email the candidate. */
export const reopenFormSchema = z.object({
  kind: z.enum(REOPEN_KINDS),
  days: z.coerce.number(REOPEN_DAYS_MESSAGE).int(REOPEN_DAYS_MESSAGE).min(MIN_REOPEN_DAYS, REOPEN_DAYS_MESSAGE).max(MAX_REOPEN_DAYS, REOPEN_DAYS_MESSAGE),
  reason: z.string(REOPEN_REASON_MESSAGE).trim().min(1, REOPEN_REASON_MESSAGE).max(MAX_REOPEN_REASON_LENGTH, `Keep the reason under ${MAX_REOPEN_REASON_LENGTH} characters.`),
  notify: z.boolean(),
});
export type ReopenForm = z.infer<typeof reopenFormSchema>;

/** Mark as withdrawn: the reason is required. */
export const withdrawFormSchema = z.object({
  reason: z.string(WITHDRAW_REASON_MESSAGE).trim().min(1, WITHDRAW_REASON_MESSAGE).max(MAX_WITHDRAW_REASON_LENGTH, `Keep the reason under ${MAX_WITHDRAW_REASON_LENGTH} characters.`),
});

/** Candidate details: a corrected name or email. */
export const detailsFormSchema = inviteFormSchema.pick({ name: true, email: true });
export type DetailsForm = z.infer<typeof detailsFormSchema>;

/** Add candidates from a file: the challenge, an optional section, and the pasted or chosen sheet. */
export const uploadFormSchema = z.object({
  challengeId: inviteFormSchema.shape.challengeId,
  section: z.string(SECTION_MESSAGE).trim().max(MAX_SECTION_LENGTH, SECTION_MESSAGE).default(""),
  sheet: z.string(SHEET_MESSAGE).max(MAX_SHEET_LENGTH, "That sheet is too large.").refine((text) => text.trim() !== "", SHEET_MESSAGE),
});
export type UploadForm = z.infer<typeof uploadFormSchema>;

/** A list of invite tokens, as Remind all and Invite all send them. */
export const tokenListSchema = z.array(inviteTokenSchema).min(1).max(MAX_TOKENS);

/** The first problem of a failed parse, as the dialog shows it. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
