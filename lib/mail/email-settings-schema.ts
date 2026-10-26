/** The sender name and footer, and every text of each email type. Checked the same way in the browser and on the server. Pure. */
import { z } from "zod";
import { DEFAULT_FOOTER } from "./email-defaults.ts";
import { allowedPlaceholders, EMAIL_TYPE_INFO, type EmailTemplate, type EmailType } from "./email-types.ts";
import { type Placeholder, placeholderProblems, placeholdersIn, TEMPLATE_MESSAGES } from "./template.ts";

export const EMAIL_LIMITS = { senderName: 80, footer: 160, subject: 200, body: 5_000, buttonLabel: 40 } as const;
/** A display name goes into the From header: no quotes, angle brackets, backslashes or line breaks. */
const SENDER_NAME_PATTERN = /^[^"\\<>\p{Cc}]+$/u;
/** One line of plain words: the button and the footer. */
const ONE_LINE_PATTERN = /^[^\p{Cc}]*$/u;
/** The footer may name the company; nothing else changes per email. */
const FOOTER_PLACEHOLDERS: readonly Placeholder[] = ["company"];

const EMAIL_FIELD_MESSAGES = {
  senderName: "Enter the name recipients see as the sender.",
  senderNameChars: "Leave out quotes, angle brackets and backslashes.",
  footer: "Enter the line under every email.",
  subject: "Enter a subject.",
  body: "Enter the email text.",
  buttonLabel: "Enter what the button says.",
  oneLine: "Keep it on one line.",
  noPlaceholders: "The button text takes no placeholders.",
  tooLong: (max: number) => `Keep it under ${max} characters.`,
} as const;

function addProblems(context: z.RefinementCtx, problems: readonly string[]): void {
  problems.forEach((message) => context.addIssue({ code: "custom", message }));
}

const oneLine = (empty: string, max: number) =>
  z.string(empty).trim().min(1, empty).max(max, EMAIL_FIELD_MESSAGES.tooLong(max)).regex(ONE_LINE_PATTERN, EMAIL_FIELD_MESSAGES.oneLine);

export const senderSchema = z.object({
  senderName: z
    .string(EMAIL_FIELD_MESSAGES.senderName)
    .trim()
    .min(1, EMAIL_FIELD_MESSAGES.senderName)
    .max(EMAIL_LIMITS.senderName, EMAIL_FIELD_MESSAGES.tooLong(EMAIL_LIMITS.senderName))
    .regex(SENDER_NAME_PATTERN, EMAIL_FIELD_MESSAGES.senderNameChars),
  // No reply-to of its own: every email's reply-to is Settings > Organisation's candidate contact.
  /** The line under every email; {{company}} allowed. Saved settings from an older version have none: the default. */
  footer: oneLine(EMAIL_FIELD_MESSAGES.footer, EMAIL_LIMITS.footer)
    .superRefine((footer, context) => addProblems(context, placeholderProblems(footer, FOOTER_PLACEHOLDERS)))
    .default(DEFAULT_FOOTER),
});
export type SenderSettings = z.output<typeof senderSchema>;
export type SenderField = keyof SenderSettings;

const subjectSchemaFor = (type: EmailType) =>
  z
    .string(EMAIL_FIELD_MESSAGES.subject)
    .trim()
    .min(1, EMAIL_FIELD_MESSAGES.subject)
    .max(EMAIL_LIMITS.subject, EMAIL_FIELD_MESSAGES.tooLong(EMAIL_LIMITS.subject))
    .superRefine((subject, context) => {
      addProblems(context, placeholderProblems(subject, allowedPlaceholders(type), EMAIL_TYPE_INFO[type].placeholders));
      if (placeholdersIn(subject).includes("link")) addProblems(context, [TEMPLATE_MESSAGES.subjectNoLink]);
    });

const bodySchemaFor = (type: EmailType) =>
  z
    .string(EMAIL_FIELD_MESSAGES.body)
    .transform((body) => body.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().min(1, EMAIL_FIELD_MESSAGES.body).max(EMAIL_LIMITS.body, EMAIL_FIELD_MESSAGES.tooLong(EMAIL_LIMITS.body)))
    .superRefine((body, context) => {
      addProblems(context, placeholderProblems(body, allowedPlaceholders(type), EMAIL_TYPE_INFO[type].placeholders));
      if (!placeholdersIn(body).includes("link")) addProblems(context, [TEMPLATE_MESSAGES.bodyNeedsLink]);
    });

/** The button's words: one line, no placeholders. Saved templates from an older version have none: the type's default. */
const buttonLabelSchemaFor = (type: EmailType) =>
  oneLine(EMAIL_FIELD_MESSAGES.buttonLabel, EMAIL_LIMITS.buttonLabel)
    .refine((label) => !label.includes("{{") && !label.includes("}}"), EMAIL_FIELD_MESSAGES.noPlaceholders)
    .default(EMAIL_TYPE_INFO[type].buttonLabel);

/** Subject, text and button of one email type; only its own placeholders are allowed, and {{link}} must be in the text. */
export function templateSchemaFor(type: EmailType): z.ZodType<EmailTemplate, unknown> {
  return z.object({ subject: subjectSchemaFor(type), body: bodySchemaFor(type), buttonLabel: buttonLabelSchemaFor(type) });
}
export type TemplateField = keyof EmailTemplate;

export type FieldProblems<Field extends string> = Readonly<Partial<Record<Field, readonly string[]>>>;

const problemsOf = <Field extends string>(parsed: z.ZodSafeParseResult<unknown>): FieldProblems<Field> =>
  parsed.success ? ({} as FieldProblems<Field>) : (z.flattenError(parsed.error).fieldErrors as FieldProblems<Field>);

/** Every problem of the sender form, by field: what the page shows under each input. */
export function senderFieldProblems(input: unknown): FieldProblems<SenderField> {
  return problemsOf(senderSchema.safeParse(input));
}

/** Every problem of one template form, by field. */
export function templateFieldProblems(type: EmailType, input: unknown): FieldProblems<TemplateField> {
  return problemsOf(templateSchemaFor(type).safeParse(input));
}
