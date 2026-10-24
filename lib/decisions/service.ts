import type { Actor } from "../history/actor.ts";
import { appendQuietly } from "../history/logging.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import type { DecisionRepository } from "../storage/decision-repository.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import { DECISION_MESSAGES, DecisionError, decisionEvent, nextDecision } from "./rules.ts";
import { DEFAULT_DECISION, type DecisionKey } from "./schema.ts";

/** Two tabs can save in between; this many fresh reads settle it. */
const MAX_SAVE_ATTEMPTS = 3;

export interface DecisionDeps {
  readonly invites: Pick<InviteRepository, "findByToken">;
  readonly decisions: DecisionRepository;
  readonly events: EventRepository;
  readonly now: () => Date;
}

async function requireSubmitted(deps: DecisionDeps, token: string): Promise<void> {
  const invite = await deps.invites.findByToken(token);
  if (invite === null || invite.removedAt !== null) throw new DecisionError(DECISION_MESSAGES.notFound);
  if (!hasStatus(invite, "submitted")) throw new DecisionError(DECISION_MESSAGES.notSubmitted);
}

/** The decision on one submission: Pending while nothing is stored. */
export async function getDecision(decisions: Pick<DecisionRepository, "get">, token: string): Promise<DecisionKey> {
  return (await decisions.get(token))?.decision ?? DEFAULT_DECISION;
}

export async function setDecision(deps: DecisionDeps, token: string, decision: DecisionKey, actor: Actor, attempt: number = 1): Promise<DecisionKey> {
  await requireSubmitted(deps, token);
  const current = await deps.decisions.get(token);
  if ((current?.decision ?? DEFAULT_DECISION) === decision) return decision;
  const next = nextDecision(current, decision, actor, token, deps.now());
  if (!(await deps.decisions.save(next, current?.version ?? null))) {
    if (attempt >= MAX_SAVE_ATTEMPTS) throw new DecisionError(DECISION_MESSAGES.changed);
    return setDecision(deps, token, decision, actor, attempt + 1);
  }
  await appendQuietly(deps.events, [decisionEvent(next)]);
  return next.decision;
}

/** Every stored decision by invite token; a token without an entry is Pending. */
export async function decisionsByToken(decisions: Pick<DecisionRepository, "list">): Promise<ReadonlyMap<string, DecisionKey>> {
  return new Map((await decisions.list()).map((record) => [record.token, record.decision]));
}

export function countPendingDecisions(invites: readonly Invite[], decisions: ReadonlyMap<string, DecisionKey>): number {
  return invites.filter((invite) => hasStatus(invite, "submitted") && (decisions.get(invite.token) ?? DEFAULT_DECISION) === DEFAULT_DECISION).length;
}
