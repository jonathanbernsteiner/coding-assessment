/** The login, setup and Team forms, validated at the boundary with the messages the pages show. */
import { z } from "zod";
import { DISPLAY_NAME_MESSAGES, MAX_DISPLAY_NAME_LENGTH } from "./display-name.ts";
import { TEAM_MESSAGES } from "./errors.ts";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./policy.ts";
import { MAX_EMAIL_LENGTH, MAX_MEMBER_NAME_LENGTH, memberIdSchema, TEAM_ROLES } from "./schema.ts";


const NAME_MESSAGE = "Enter the teammate's name.";
const EMAIL_MESSAGE = "Enter a valid email address.";
const ROLE_MESSAGE = "Choose Owner or Reviewer.";
const PASSWORD_MESSAGE = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;

/** Anything that does not fit fails as a wrong login, so the form says nothing about why. */
export const loginFormSchema = z.object({
  /** Empty: the break-glass password alone. */
  email: z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).transform((email) => (email === "" ? null : email)),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
export type LoginForm = z.infer<typeof loginFormSchema>;

export const passwordFormSchema = z
  .object({
    password: z.string(PASSWORD_MESSAGE).min(MIN_PASSWORD_LENGTH, PASSWORD_MESSAGE).max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters.`),
    confirm: z.string("Type the password a second time."),
  })
  .refine(({ password, confirm }) => password === confirm, { message: "The two passwords are not the same.", path: ["confirm"] });

export const roleFormSchema = z.enum(TEAM_ROLES, ROLE_MESSAGE);
export const memberIdFormSchema = memberIdSchema;

export const addMemberFormSchema = z.object({
  name: z.string(NAME_MESSAGE).trim().min(1, NAME_MESSAGE).max(MAX_MEMBER_NAME_LENGTH, "That name is too long."),
  email: z.string(EMAIL_MESSAGE).trim().toLowerCase().max(MAX_EMAIL_LENGTH, EMAIL_MESSAGE).pipe(z.email(EMAIL_MESSAGE)),
  role: roleFormSchema,
});
export type AddMemberForm = z.infer<typeof addMemberFormSchema>;

const FIRST_NAME_MESSAGE = "Enter your first name.";
const CURRENT_PASSWORD_MESSAGE = "Enter your current password.";

/** The Profile card: the display name (empty: the initials), first name, last name and the contact (login) email. */
export const profileFormSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(MAX_DISPLAY_NAME_LENGTH, DISPLAY_NAME_MESSAGES.tooLong)
    .regex(/^[\p{L}\p{N}]*$/u, DISPLAY_NAME_MESSAGES.chars)
    .default(""),
  firstName: z.string(FIRST_NAME_MESSAGE).trim().min(1, FIRST_NAME_MESSAGE).max(MAX_MEMBER_NAME_LENGTH, "That name is too long."),
  lastName: z.string("Enter your last name.").trim().max(MAX_MEMBER_NAME_LENGTH, "That name is too long."),
  email: z.string(EMAIL_MESSAGE).trim().toLowerCase().max(MAX_EMAIL_LENGTH, EMAIL_MESSAGE).pipe(z.email(EMAIL_MESSAGE)),
  /** Only needed when the email changes (lib/team/profile.ts). */
  currentPassword: z.string().max(MAX_PASSWORD_LENGTH).optional(),
});
/** The display name may be left out: then it is empty, the initials. */
export type ProfileForm = Omit<z.infer<typeof profileFormSchema>, "displayName"> & { readonly displayName?: string };

/** The Change password dialog: the current one, then the new one twice. */
export const changePasswordFormSchema = z
  .object({ current: z.string(CURRENT_PASSWORD_MESSAGE).min(1, CURRENT_PASSWORD_MESSAGE).max(MAX_PASSWORD_LENGTH) })
  .and(passwordFormSchema);
export type ChangePasswordForm = z.infer<typeof changePasswordFormSchema>;

/** What a login or setup form shows after a failed try. */
export interface FormState {
  readonly error: string | null;
  /** Where the form sends the browser after a successful login; the action answers instead of redirecting mid-stream. */
  readonly redirectTo?: string;
  /** The password matched: the form asks for the code next, or (two-factor required) sets it up. */
  readonly step?: "code" | "setup";
  /** A line that is not an error (Forgot password's answer). */
  readonly notice?: string;
}

/** The code step of a login: 6 digits from the app, or a recovery code; anything else fails as a wrong code. */
export const loginCodeFormSchema = z.object({ code: z.string().trim().min(1).max(32) });

/** Forgot password: only the email. A malformed one gets the same answer as an unknown one. */
export const forgotPasswordFormSchema = z.object({ email: z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email(EMAIL_MESSAGE)) });

/** The first problem of a failed parse, as the form shows it. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? TEAM_MESSAGES.unexpected;
}
