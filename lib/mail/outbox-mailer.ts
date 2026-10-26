/**
 * The local mail backend (MAIL_BACKEND=outbox): nothing is sent. Every message lands as one JSON
 * file under the outbox folder and one line in the server log, so dialogs and tests can show
 * "sent" without a provider.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Mailer, MailMessage } from "./mailer.ts";
import { logLine } from "../log.ts";

const SAFE_NAME = /[^a-z0-9@.-]+/gi;

const fileNameOf = (message: MailMessage, at: Date) => `${at.toISOString().replace(/[:.]/g, "-")}-${message.to.replace(SAFE_NAME, "_")}.json`;

export function createOutboxMailer(dir: string, now: () => Date = () => new Date(), log: (line: string) => void = logLine): Mailer {
  return {
    async send(message) {
      await mkdir(dir, { recursive: true });
      const name = fileNameOf(message, now());
      await writeFile(join(dir, name), `${JSON.stringify(message, null, 2)}\n`);
      log(`[outbox] "${message.subject}" to ${message.to} written to ${join(dir, name)}`);
      return { id: name };
    },
  };
}
