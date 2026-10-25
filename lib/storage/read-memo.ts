/**
 * Request-scoped memoisation of the stores' reads. A page and its loaders ask for the same lists
 * several times (the invites for the board and for the counts, the challenges for the cards and
 * for the invite dialog); with this wrapper each distinct read goes to storage once per Stores
 * instance, and every write through the instance forgets everything read so far, so a read after
 * a write always sees the write. The instance lives for one request (lib/server/request-stores.ts).
 */
import type { ChallengeCatalog } from "../challenges/store.ts";
import { UnknownChallengeError } from "../challenges/registry.ts";
import { type RoleCatalog, UnknownRoleError } from "../roles/store.ts";
import { ROLE_MESSAGES } from "../roles/texts.ts";
import type { Stores } from "./stores.ts";

type AsyncMethod<A extends readonly unknown[], R> = (...args: A) => Promise<R>;

/** What one request remembers; shared by every Stores instance of the request (lib/server/request-stores.ts), so a write through any of them is seen by all. */
export interface ReadMemo {
  /** Remembers the result per method name and arguments; a failed read is not remembered. */
  read<A extends readonly unknown[], R>(name: string, method: AsyncMethod<A, R>): AsyncMethod<A, R>;
  /** Forgets every remembered read before and after the write. */
  write<A extends readonly unknown[], R>(method: AsyncMethod<A, R>): AsyncMethod<A, R>;
}

export function createReadMemo(): ReadMemo {
  let remembered: ReadonlyMap<string, Promise<unknown>> = new Map();
  const forget = () => {
    remembered = new Map();
  };
  return {
    read(name, method) {
      return (...args) => {
        const key = `${name}:${JSON.stringify(args)}`;
        const hit = remembered.get(key);
        if (hit !== undefined) return hit as ReturnType<typeof method>;
        const pending = method(...args);
        remembered = new Map([...remembered, [key, pending]]);
        pending.catch(() => {
          remembered = new Map([...remembered].filter(([stored]) => stored !== key));
        });
        return pending;
      };
    },
    write(method) {
      return async (...args) => {
        forget();
        try {
          return await method(...args);
        } finally {
          forget();
        }
      };
    },
  };
}

/** The challenge catalog on one memoised list: get and find read the list instead of one row each. */
function memoChallenges(memo: ReadMemo, challenges: ChallengeCatalog): ChallengeCatalog {
  const list = memo.read("challenges.list", () => challenges.list());
  const find = async (id: string) => (await list()).find((challenge) => challenge.id === id) ?? null;
  return {
    list,
    find,
    async get(id) {
      const found = await find(id);
      if (found === null) throw new UnknownChallengeError(`Unknown challenge "${id}"`);
      return found;
    },
    choices: memo.read("challenges.choices", () => challenges.choices()),
    create: memo.write((challenge) => challenges.create(challenge)),
    save: memo.write((next, expectedVersion) => challenges.save(next, expectedVersion)),
    delete: memo.write((id) => challenges.delete(id)),
  };
}

/** The roles on one memoised list, as the catalog itself reads them. */
function memoRoles(memo: ReadMemo, roles: RoleCatalog): RoleCatalog {
  const list = memo.read("roles.list", () => roles.list());
  const find = async (id: string) => (await list()).find((role) => role.id === id) ?? null;
  return {
    list,
    find,
    async get(id) {
      const found = await find(id);
      if (found === null) throw new UnknownRoleError(ROLE_MESSAGES.unknown);
      return found;
    },
    create: memo.write((role) => roles.create(role)),
    save: memo.write((next, expectedVersion) => roles.save(next, expectedVersion)),
    delete: memo.write((id, expectedVersion) => roles.delete(id, expectedVersion)),
  };
}

/** The stores with their reads remembered for the life of the instance; files (artifacts, recordings, media) are read as before. */
export function withReadMemo(stores: Stores, memo: ReadMemo = createReadMemo()): Stores {
  const { invites, transcripts, verdicts, decisions, events } = stores;
  const optionalDelete = (deleteByToken: ((token: string) => Promise<void>) | undefined) => (deleteByToken === undefined ? {} : { deleteByToken: memo.write(deleteByToken) });
  return {
    ...stores,
    invites: {
      findByToken: memo.read("invites.findByToken", (token) => invites.findByToken(token)),
      listByStatus: memo.read("invites.listByStatus", (statuses) => invites.listByStatus(statuses)),
      listByEmail: memo.read("invites.listByEmail", (email) => invites.listByEmail(email)),
      create: memo.write((invite) => invites.create(invite)),
      save: memo.write((next, expectedVersion) => invites.save(next, expectedVersion)),
      delete: memo.write((token) => invites.delete(token)),
    },
    transcripts: {
      get: memo.read("transcripts.get", (token) => transcripts.get(token)),
      list: memo.read("transcripts.list", () => transcripts.list()),
      claim: memo.write((next, canReplace) => transcripts.claim(next, canReplace)),
      finish: memo.write((next) => transcripts.finish(next)),
      delete: memo.write((token) => transcripts.delete(token)),
    },
    verdicts: {
      listByToken: memo.read("verdicts.listByToken", (token) => verdicts.listByToken(token)),
      list: memo.read("verdicts.list", () => verdicts.list()),
      save: memo.write((verdict, expectedVersion) => verdicts.save(verdict, expectedVersion)),
      ...optionalDelete(verdicts.deleteByToken),
    },
    decisions: {
      get: memo.read("decisions.get", (token) => decisions.get(token)),
      list: memo.read("decisions.list", () => decisions.list()),
      save: memo.write((record, expectedVersion) => decisions.save(record, expectedVersion)),
      ...optionalDelete(decisions.deleteByToken),
    },
    events: {
      append: memo.write((list) => events.append(list)),
      listByToken: memo.read("events.listByToken", (token) => events.listByToken(token)),
      ...optionalDelete(events.deleteByToken),
    },
    challenges: memoChallenges(memo, stores.challenges),
    roles: memoRoles(memo, stores.roles),
  };
}
