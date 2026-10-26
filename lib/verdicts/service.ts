import type { Actor } from "../history/actor.ts";
import { appendQuietly } from "../history/logging.ts";
import { hasStatus } from "../invite/schema.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { VerdictRepository } from "../storage/verdict-repository.ts";
import { NoteError, nextNote, noteEvent, ownNote } from "./rules.ts";
import { NOTE_MESSAGES } from "./texts.ts";
import type { NoteForm, Verdict } from "./schema.ts";

/** Two tabs of one reviewer can save in between; this many fresh reads settle it. */
const MAX_SAVE_ATTEMPTS = 3;

export interface NoteDeps {
  readonly invites: Pick<InviteRepository, "findByToken">;
  /** The notes live in the verdicts store (one row per reviewer and submission). */
  readonly verdicts: VerdictRepository;
  readonly events: EventRepository;
  readonly now: () => Date;
}

async function requireSubmitted(deps: NoteDeps, token: string): Promise<void> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || invite.removedAt !== null) throw new NoteError(NOTE_MESSAGES.notFound);
  if (!hasStatus(invite, "submitted")) throw new NoteError(NOTE_MESSAGES.notSubmitted);
}

/**
 * Writes or changes `reviewer`'s own note on a submitted assessment and logs it to the history.
 * Other reviewers' notes are never touched: each reviewer has their own.
 */
export async function saveNote(deps: NoteDeps, token: string, reviewer: Actor, form: NoteForm, attempt: number = 1): Promise<Verdict> {
  await requireSubmitted(deps, token);
  const current = ownNote(await deps.verdicts.listByToken(token), reviewer);
  const next = nextNote(current, form, reviewer, token, deps.now());
  if (!(await deps.verdicts.save(next, current?.version ?? null))) {
    if (attempt >= MAX_SAVE_ATTEMPTS) throw new NoteError(NOTE_MESSAGES.changed);
    return saveNote(deps, token, reviewer, form, attempt + 1);
  }
  await appendQuietly(deps.events, [noteEvent(next, current !== null)]);
  return next;
}
