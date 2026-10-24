import type { Actor } from "../history/actor.ts";
import { appendQuietly } from "../history/logging.ts";
import { hasStatus } from "../invite/schema.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { VerdictRepository } from "../storage/verdict-repository.ts";
import { nextVerdict, ownVerdict, VERDICT_MESSAGES, VerdictError, verdictEvent } from "./rules.ts";
import type { Verdict, VerdictForm } from "./schema.ts";

/** Two tabs of one reviewer can save in between; this many fresh reads settle it. */
const MAX_SAVE_ATTEMPTS = 3;

export interface VerdictDeps {
  readonly invites: Pick<InviteRepository, "findByToken">;
  readonly verdicts: VerdictRepository;
  readonly events: EventRepository;
  readonly now: () => Date;
}

async function requireSubmitted(deps: VerdictDeps, token: string): Promise<void> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || invite.removedAt !== null) throw new VerdictError(VERDICT_MESSAGES.notFound);
  if (!hasStatus(invite, "submitted")) throw new VerdictError(VERDICT_MESSAGES.notSubmitted);
}

/**
 * Gives or changes `reviewer`'s own verdict on a submitted assessment and logs it to the history.
 * Other reviewers' verdicts are never touched: each reviewer has their own.
 */
export async function recordVerdict(deps: VerdictDeps, token: string, reviewer: Actor, form: VerdictForm, attempt: number = 1): Promise<Verdict> {
  await requireSubmitted(deps, token);
  const current = ownVerdict(await deps.verdicts.listByToken(token), reviewer);
  const next = nextVerdict(current, form, reviewer, token, deps.now());
  if (!(await deps.verdicts.save(next, current?.version ?? null))) {
    if (attempt >= MAX_SAVE_ATTEMPTS) throw new VerdictError(VERDICT_MESSAGES.changed);
    return recordVerdict(deps, token, reviewer, form, attempt + 1);
  }
  await appendQuietly(deps.events, [verdictEvent(next, current !== null)]);
  return next;
}
