import type { ChallengeCatalog } from "../challenges/store.ts";
import type { Mailer } from "../mail/mailer.ts";
import type { RoleCatalog } from "../roles/store.ts";
import type { SettingsRepository } from "../settings/repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { TranscriptRepository } from "../storage/transcript-repository.ts";

/** What the company side touches, passed in so tests use fakes and a fixed clock. */
export interface AdminDeps {
  readonly invites: InviteRepository;
  /** The challenge settings as stored: deadlines, titles. */
  readonly challenges: ChallengeCatalog;
  /** The roles: a filled one refuses new invites. */
  readonly roles: RoleCatalog;
  /** For Transcribed on the board. */
  readonly transcripts: TranscriptRepository;
  /** Null until RESEND_API_KEY and INVITE_FROM are set: invites are then created without email. */
  readonly mailer: Mailer | null;
  /** The owner's email settings: sender name, reply-to, invite subject and text. */
  readonly settings: SettingsRepository;
  readonly now: () => Date;
}
