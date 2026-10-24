import type { Mailer } from "../mail/mailer.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { TranscriptRepository } from "../storage/transcript-repository.ts";

/** What the company side touches, passed in so tests use fakes and a fixed clock. */
export interface AdminDeps {
  readonly invites: InviteRepository;
  /** For Transcribed on the board. */
  readonly transcripts: TranscriptRepository;
  /** Null until RESEND_API_KEY and INVITE_FROM are set: invites are then created without email. */
  readonly mailer: Mailer | null;
  readonly now: () => Date;
}
