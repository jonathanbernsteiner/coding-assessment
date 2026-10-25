import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { type Invite, inviteSchema, inviteTokenSchema } from "../../invite/schema.ts";
import { logError } from "../../log.ts";
import { InviteExistsError, type InviteRepository } from "../invite-repository.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "./client.ts";

/** PostgREST hands out at most this many rows per request; listings page through. */
const PAGE_SIZE = 1_000;
const rowSchema = z.object({ data: z.unknown() });

function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

const TOKEN_HINT_LENGTH = 8;
const tokenOfRow = z.object({ token: z.string() });

/** One broken row must not stop the auto-submit sweep for everybody else; the log names the row and the first problem. */
function parseForListing(row: unknown): Invite | null {
  const { data } = rowSchema.parse(row);
  const parsed = inviteSchema.safeParse(data);
  if (parsed.success) return parsed.data;
  const token = tokenOfRow.safeParse(data);
  const first = parsed.error.issues[0];
  logError(`Skip unreadable invite row ${token.success ? token.data.token.slice(0, TOKEN_HINT_LENGTH) : "(no token)"} at ${first?.path.join(".") ?? "?"}`, parsed.error);
  return null;
}

/**
 * Invites in Postgres (supabase/migrations). save() is one UPDATE ... WHERE token = $1 AND
 * version = $2: Postgres re-checks the WHERE after taking the row lock, so of two concurrent
 * boots or submits exactly one matches and the other gets zero rows back.
 */
export function createSupabaseInviteRepository(client: SupabaseClient, options: SupabaseOptions): InviteRepository {
  const table = tableName(options, "invites");

  /** One filter, paged through: by status, or by the email inside the invite's data. */
  type Filter = { readonly status: readonly string[] } | { readonly email: string };

  async function listPage(filter: Filter, from: number): Promise<readonly Invite[]> {
    const query = client.from(table).select("data");
    const filtered = "status" in filter ? query.in("status", [...filter.status]) : query.eq("data->>email", filter.email);
    const { data, error } = await filtered.order("token").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("status" in filter ? `List invites by status ${filter.status.join(", ")}` : "List invites by email", error);
    const page = data.map(parseForListing).filter((invite): invite is Invite => invite !== null);
    if (data.length < PAGE_SIZE) return page;
    return [...page, ...(await listPage(filter, from + PAGE_SIZE))];
  }

  return {
    async findByToken(token) {
      const { data, error } = await client.from(table).select("data").eq("token", checkedToken(token)).maybeSingle();
      if (error !== null) throw supabaseError("Read invite", error);
      return data === null ? null : inviteSchema.parse(rowSchema.parse(data).data);
    },

    async create(invite) {
      const valid = inviteSchema.parse(invite);
      const { error } = await client.from(table).insert({ token: checkedToken(valid.token), data: valid });
      if (isUniqueViolation(error)) throw new InviteExistsError("An invite with this token already exists");
      if (error !== null) throw supabaseError("Create invite", error);
    },

    async save(next, expectedVersion) {
      const valid = inviteSchema.parse(next);
      const { data, error } = await client
        .from(table)
        .update({ data: valid, updated_at: new Date().toISOString() })
        .eq("token", checkedToken(valid.token))
        .eq("version", expectedVersion)
        .select("token");
      if (error !== null) throw supabaseError("Save invite", error);
      return data.length === 1;
    },

    listByStatus: (statuses) => (statuses.length === 0 ? Promise.resolve([]) : listPage({ status: statuses }, 0)),

    listByEmail: (email) => listPage({ email }, 0),

    /** The transcript row goes with it (on delete cascade). */
    async delete(token) {
      const { error } = await client.from(table).delete().eq("token", checkedToken(token));
      if (error !== null) throw supabaseError("Delete invite", error);
    },
  };
}
