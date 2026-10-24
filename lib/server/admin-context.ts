import { type AppConfig, loadConfig } from "../config.ts";
import type { AdminDeps } from "../admin/deps.ts";
import { createResendMailer } from "../mail/resend.ts";
import { mailSetup, type MailSetup } from "../mail/setup.ts";
import { createStores } from "../storage/stores.ts";

export interface AdminContext {
  readonly config: AppConfig;
  readonly mail: MailSetup;
  readonly deps: AdminDeps;
}

/** Wires storage and the mailer for one company request. Cheap: nothing connects yet. */
export function adminContext(): AdminContext {
  const config = loadConfig();
  const mail = mailSetup();
  const mailer = mail.isReady ? createResendMailer({ apiKey: mail.apiKey, from: mail.from }) : null;
  const { invites, transcripts } = createStores(config.storage);
  return { config, mail, deps: { invites, transcripts, mailer, now: () => new Date() } };
}
