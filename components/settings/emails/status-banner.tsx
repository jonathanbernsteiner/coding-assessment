import type { MailStatus } from "../../../lib/mail/mail-status.ts";
import { EMAILS_TEXT } from "./texts.ts";

const TEXT = EMAILS_TEXT.banner;

/** The banner on top of Settings > Emails: sending is on (and from where), local outbox, or off with the two steps to turn it on. */
export function StatusBanner({ status }: { readonly status: MailStatus }) {
  if (status.kind === "resend") return <p className="emails-banner emails-banner--on" role="status">{TEXT.on(status.from)}</p>;
  if (status.kind === "outbox") return <p className="emails-banner emails-banner--on" role="status">{TEXT.outbox(status.dir)}</p>;
  return (
    <div className="emails-banner emails-banner--off" role="status">
      <p>
        <strong>{TEXT.off}</strong> {TEXT.problem(status.problem)}
      </p>
      <p>{TEXT.turnOn}</p>
      <ol>
        <li>{TEXT.stepDns}</li>
        <li>{TEXT.stepKey}</li>
      </ol>
    </div>
  );
}
