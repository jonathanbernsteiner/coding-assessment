import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { byTime, type InviteEvent, inviteEventSchema } from "../../history/events.ts";
import { logError } from "../../log.ts";
import { checkedToken } from "../checked-token.ts";
import type { EventRepository } from "../event-repository.ts";
import { supabaseError, type SupabaseOptions, tableName } from "./client.ts";

const PAGE_SIZE = 1_000;
const rowSchema = z.object({ data: z.unknown() });

/** One broken row must not hide the rest of a candidate's history. */
function parseForListing(row: unknown): InviteEvent | null {
  const parsed = inviteEventSchema.safeParse(rowSchema.parse(row).data);
  if (parsed.success) return parsed.data;
  logError("Skip unreadable history row", parsed.error);
  return null;
}

/** The first of several events with one (token, key) in a batch; Postgres skips the stored ones. */
const firstPerKey = (events: readonly InviteEvent[]) =>
  events.filter((event, index) => events.findIndex((other) => other.token === event.token && other.key === event.key) === index);

const rowOf = (event: InviteEvent) => ({ token: checkedToken(event.token), key: event.key, type: event.type, at: event.at, data: event });

/**
 * History in Postgres (supabase/migrations): INSERT ... ON CONFLICT (token, key) DO NOTHING. The
 * service role may only select and insert there, and a trigger refuses every UPDATE: append only.
 */
export function createSupabaseEventRepository(client: SupabaseClient, options: SupabaseOptions): EventRepository {
  const table = tableName(options, "invite_events");

  async function listPage(token: string, from: number): Promise<readonly InviteEvent[]> {
    const { data, error } = await client.from(table).select("data").eq("token", token).order("at").order("id").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List history events", error);
    const page = data.map(parseForListing).filter((event): event is InviteEvent => event !== null);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(token, from + PAGE_SIZE))];
  }

  return {
    async append(events) {
      const rows = firstPerKey(events.map((event) => inviteEventSchema.parse(event))).map(rowOf);
      if (rows.length === 0) return 0;
      const { data, error } = await client.from(table).upsert(rows, { onConflict: "token,key", ignoreDuplicates: true }).select("key");
      if (error !== null) throw supabaseError("Append history events", error);
      return data.length;
    },
    listByToken: async (token) => (await listPage(checkedToken(token), 0)).toSorted(byTime),
  };
}
