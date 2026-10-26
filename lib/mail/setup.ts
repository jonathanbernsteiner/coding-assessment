import { z } from "zod";

/** Resend keys start with "re_". */
const RESEND_KEY_PATTERN = /^re_\w{8,}$/;
/** "noreply@example.org" or "Coding Assessment <noreply@example.org>". */
const NAMED_ADDRESS_PATTERN = /^[^<>]+<([^<>\s]+)>$/;

const senderSchema = z
  .string()
  .trim()
  .refine((value) => z.email().safeParse(NAMED_ADDRESS_PATTERN.exec(value)?.[1] ?? value).success, {
    message: 'INVITE_FROM must be an address or "Name <address>"',
  });

const envSchema = z.object({
  RESEND_API_KEY: z.string().trim().regex(RESEND_KEY_PATTERN, "RESEND_API_KEY does not look like a Resend key"),
  INVITE_FROM: senderSchema,
});

const MAIL_ENV_NAMES = ["RESEND_API_KEY", "INVITE_FROM"] as const;
/** MAIL_BACKEND=outbox: local dev writes every email to a folder instead of sending (lib/mail/outbox-mailer.ts). */
const OUTBOX_BACKEND = "outbox";
const OUTBOX_FROM = "Coding Assessment <noreply@assessment.local>";
const DEFAULT_DATA_DIR = ".data";
const OUTBOX_FOLDER = "outbox";

/** Ready to send, or why not. The problem names the variable only, never its value. */
export type MailSetup =
  | { readonly isReady: true; readonly backend: "resend"; readonly apiKey: string; readonly from: string }
  | { readonly isReady: true; readonly backend: "outbox"; readonly dir: string; readonly from: string }
  | { readonly isReady: false; readonly problem: string };

/** Email goes out only when both RESEND_API_KEY and INVITE_FROM are set and valid, or MAIL_BACKEND=outbox keeps it on disk. */
export function mailSetup(env: Readonly<Record<string, string | undefined>> = process.env): MailSetup {
  if ((env.MAIL_BACKEND ?? "").trim() === OUTBOX_BACKEND) {
    const dir = (env.MAIL_OUTBOX_DIR ?? "").trim() || `${(env.DATA_DIR ?? "").trim() || DEFAULT_DATA_DIR}/${OUTBOX_FOLDER}`;
    return { isReady: true, backend: OUTBOX_BACKEND, dir, from: OUTBOX_FROM };
  }
  const missing = MAIL_ENV_NAMES.filter((name) => (env[name] ?? "").trim() === "");
  if (missing.length > 0) return { isReady: false, problem: `${missing.join(" and ")} not set` };
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return { isReady: false, problem: parsed.error.issues.map((issue) => issue.message).join("; ") };
  return { isReady: true, backend: "resend", apiKey: parsed.data.RESEND_API_KEY, from: parsed.data.INVITE_FROM };
}
