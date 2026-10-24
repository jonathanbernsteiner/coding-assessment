/** The mail seam: what the app sends, and the one method a provider (Resend, a test fake) implements. */
export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  /** Where replies go; the sender address itself is a no-reply. */
  readonly replyTo: string;
  /** The display name in From (email settings); the address is always INVITE_FROM's. */
  readonly fromName?: string;
}

export interface SentMail {
  /** The provider's id for the message, for its logs. */
  readonly id: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<SentMail>;
}

/** Sending failed. The message is for the server log; the company side shows its own text. */
export class MailSendError extends Error {
  name = "MailSendError";
}
