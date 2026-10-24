import { z } from "zod";
import { type Mailer, MailSendError } from "./mailer.ts";
import { withDisplayName } from "./sender.ts";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 15_000;
const MAX_DETAIL_CHARS = 300;

const sentSchema = z.object({ id: z.string().min(1) });
const failureSchema = z.object({ message: z.string() }).partial();

export interface ResendOptions {
  readonly apiKey: string;
  /** The sender, from INVITE_FROM. Its domain must be verified in Resend. */
  readonly from: string;
  /** Injected in tests; the global fetch otherwise. */
  readonly fetch?: typeof fetch;
}

/** Resend's own error message when the body is its JSON error, else the raw body. */
function detailOf(body: string): string {
  try {
    const parsed = failureSchema.safeParse(JSON.parse(body));
    if (parsed.success && parsed.data.message !== undefined) return parsed.data.message.slice(0, MAX_DETAIL_CHARS);
  } catch {
    // Not JSON (a proxy's error page): the raw text below is the detail.
  }
  return body.slice(0, MAX_DETAIL_CHARS);
}

/** Sends through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer(options: ResendOptions): Mailer {
  const send = options.fetch ?? fetch;
  return {
    async send(message) {
      const response = await send(RESEND_EMAILS_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: message.fromName === undefined ? options.from : withDisplayName(options.from, message.fromName), to: [message.to], subject: message.subject, html: message.html, text: message.text, reply_to: message.replyTo }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      }).catch((error: unknown) => {
        throw new MailSendError("Resend could not be reached", { cause: error });
      });
      if (!response.ok) throw new MailSendError(`Resend answered HTTP ${response.status}: ${detailOf(await response.text())}`);
      const sent = sentSchema.safeParse(await response.json().catch(() => null));
      if (!sent.success) throw new MailSendError("Resend accepted the email but sent no id back");
      return { id: sent.data.id };
    },
  };
}
