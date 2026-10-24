import { appendFile, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { byTime, type InviteEvent, inviteEventSchema } from "../history/events.ts";
import { checkedToken } from "./checked-token.ts";
import type { EventRepository } from "./event-repository.ts";
import { withFileLock } from "./file-lock.ts";
import { hasErrorCode } from "./fs-errors.ts";

const EVENTS_FOLDER = "events";
const LINES_EXTENSION = ".jsonl";

async function readLines(path: string): Promise<readonly InviteEvent[]> {
  try {
    const text = await readFile(path, "utf8");
    return text.split("\n").filter((line) => line.trim() !== "").map((line) => inviteEventSchema.parse(JSON.parse(line)));
  } catch (error: unknown) {
    if (hasErrorCode(error, "ENOENT")) return [];
    throw new Error(`History file ${path} is unreadable`, { cause: error });
  }
}

/** Only the first of several events with one key counts, as in the table's unique (token, key). */
function newOnes(stored: readonly InviteEvent[], incoming: readonly InviteEvent[]): readonly InviteEvent[] {
  return incoming.filter((event, index) => !stored.some((old) => old.key === event.key) && incoming.findIndex((other) => other.key === event.key) === index);
}

const groupByToken = (events: readonly InviteEvent[]) => [...new Set(events.map((event) => event.token))].map((token) => events.filter((event) => event.token === token));

/** Local dev store: one JSON line per event under `<dataDir>/events/<token>.jsonl`. Lines are only ever added. */
export function createJsonFileEventRepository(dataDir: string): EventRepository {
  const folder = join(dataDir, EVENTS_FOLDER);
  const pathOf = (token: string) => join(folder, `${checkedToken(token)}${LINES_EXTENSION}`);

  async function appendFor(events: readonly InviteEvent[]): Promise<number> {
    const path = pathOf(events[0]?.token ?? "");
    return withFileLock(`${path}.lock`, async () => {
      const added = newOnes(await readLines(path), events);
      if (added.length > 0) await appendFile(path, added.map((event) => `${JSON.stringify(event)}\n`).join(""));
      return added.length;
    });
  }

  return {
    async append(events) {
      const parsed = events.map((event) => inviteEventSchema.parse(event));
      if (parsed.length === 0) return 0;
      await mkdir(folder, { recursive: true });
      const counts = await Promise.all(groupByToken(parsed).map(appendFor));
      return counts.reduce((sum, count) => sum + count, 0);
    },
    listByToken: async (token) => (await readLines(pathOf(token))).toSorted(byTime),
    deleteByToken: async (token) => rm(pathOf(token), { force: true }),
  };
}
