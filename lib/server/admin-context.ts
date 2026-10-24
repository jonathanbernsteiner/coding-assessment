import { type AppConfig, loadConfig } from "../config.ts";
import type { AdminDeps } from "../admin/deps.ts";
import type { Actor } from "../history/actor.ts";
import { createResendMailer } from "../mail/resend.ts";
import { mailSetup, type MailSetup } from "../mail/setup.ts";
import { createSettingsRepository } from "../settings/store.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import { createStores } from "../storage/stores.ts";
import type { VerdictRepository } from "../storage/verdict-repository.ts";

export interface AdminContext {
  readonly config: AppConfig;
  readonly mail: MailSetup;
  readonly deps: AdminDeps;
  readonly verdicts: VerdictRepository;
  readonly events: EventRepository;
}

/**
 * Wires storage and the mailer for one company request. Cheap: nothing connects yet. Changes made
 * through it are logged to the candidate history as done by `actor` (null on read only pages).
 */
export function adminContext(actor: Actor | null = null): AdminContext {
  const config = loadConfig();
  const mail = mailSetup();
  const mailer = mail.isReady ? createResendMailer({ apiKey: mail.apiKey, from: mail.from }) : null;
  const { invites, transcripts, verdicts, events, challenges, roles } = createStores(config.storage, actor);
  const settings = createSettingsRepository(config.storage);
  return { config, mail, deps: { invites, challenges, roles, transcripts, mailer, settings, now: () => new Date() }, verdicts, events };
}
