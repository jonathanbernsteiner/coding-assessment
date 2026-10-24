/**
 * The one hook between the existing flows and the history: the invite and transcript repositories,
 * wrapped so every save that lands also appends the events it stands for (derive.ts). The services
 * stay as they are. Logging never fails a save: a lost event is logged, the candidate's work is not.
 */
import type { Invite } from "../invite/schema.ts";
import { logError } from "../log.ts";
import type { EventRepository } from "../storage/event-repository.ts";
import type { InviteRepository } from "../storage/invite-repository.ts";
import type { Stores } from "../storage/stores.ts";
import type { TranscriptRecord } from "../transcription/record.ts";
import type { TranscriptRepository } from "../storage/transcript-repository.ts";
import type { Actor } from "./actor.ts";
import { eventsBetween, transcribedEvent } from "./derive.ts";
import type { NewInviteEvent } from "./events.ts";

const TOKEN_HINT_LENGTH = 8;
const hint = (token: string) => token.slice(0, TOKEN_HINT_LENGTH);

/** Appends, and logs instead of throwing when the history cannot be written. */
export async function appendQuietly(events: EventRepository, list: readonly NewInviteEvent[]): Promise<void> {
  if (list.length === 0) return;
  try {
    await events.append(list);
  } catch (error: unknown) {
    logError(`Log history events ${list.map((event) => event.type).join(", ")} of invite ${hint(list[0]?.token ?? "")}`, error);
  }
}

/**
 * Invites whose saves are logged. A save is diffed against the invite at the version it replaces:
 * the one this repository last read or saved (the services always read first), else one read now.
 */
export function withInviteHistory(invites: InviteRepository, events: EventRepository, actor: Actor | null): InviteRepository {
  // Per repository, and repositories live for one request: the last version seen of each invite.
  let known: ReadonlyMap<string, Invite> = new Map();
  const rememberAll = (found: readonly Invite[]): readonly Invite[] => {
    known = new Map([...known, ...found.map((invite) => [invite.token, invite] as const)]);
    return found;
  };
  const remember = (found: Invite | null): Invite | null => {
    if (found !== null) rememberAll([found]);
    return found;
  };

  async function previousOf(token: string, expectedVersion: number): Promise<Invite | null> {
    const cached = known.get(token);
    if (cached?.version === expectedVersion) return cached;
    try {
      const stored = await invites.findByToken(token);
      return stored?.version === expectedVersion ? stored : null;
    } catch (error: unknown) {
      logError(`Read invite ${hint(token)} before logging its save`, error);
      return null;
    }
  }

  return {
    findByToken: async (token) => remember(await invites.findByToken(token)),
    listByStatus: async (statuses) => rememberAll(await invites.listByStatus(statuses)),
    listByEmail: async (email) => rememberAll(await invites.listByEmail(email)),
    async create(invite) {
      await invites.create(invite);
      remember(invite);
      await appendQuietly(events, eventsBetween(null, invite, actor));
    },
    async save(next, expectedVersion) {
      const previous = await previousOf(next.token, expectedVersion);
      if (!(await invites.save(next, expectedVersion))) return false;
      remember(next);
      if (previous !== null) await appendQuietly(events, eventsBetween(previous, next, actor));
      return true;
    },
    // A deleted invite takes its history along (the foreign key in Postgres); nothing is logged.
    async delete(token) {
      await invites.delete(token);
      known = new Map([...known].filter(([key]) => key !== token));
    },
  };
}

async function logTranscribed(events: EventRepository, record: TranscriptRecord, isSaved: boolean): Promise<boolean> {
  const event = isSaved ? transcribedEvent(record) : null;
  if (event !== null) await appendQuietly(events, [event]);
  return isSaved;
}

/** Transcripts whose finished runs are logged as "transcribed". */
export function withTranscriptHistory(transcripts: TranscriptRepository, events: EventRepository): TranscriptRepository {
  return {
    get: (token) => transcripts.get(token),
    list: () => transcripts.list(),
    claim: async (next, canReplace) => logTranscribed(events, next, await transcripts.claim(next, canReplace)),
    finish: async (next) => logTranscribed(events, next, await transcripts.finish(next)),
    delete: (token) => transcripts.delete(token),
  };
}

/**
 * Wires the history in: saves through the returned invites and transcripts log their events, as done
 * by `actor` (the team member of a company request; null for candidates, crons and scripts).
 */
export function withHistory(stores: Stores, actor: Actor | null): Stores {
  return {
    ...stores,
    invites: withInviteHistory(stores.invites, stores.events, actor),
    transcripts: withTranscriptHistory(stores.transcripts, stores.events),
  };
}
