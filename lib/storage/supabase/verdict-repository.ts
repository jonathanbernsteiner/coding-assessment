import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { logError } from "../../log.ts";
import { type Verdict, verdictSchema } from "../../verdicts/schema.ts";
import { checkedToken } from "../checked-token.ts";
import type { VerdictRepository } from "../verdict-repository.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "./client.ts";

const PAGE_SIZE = 1_000;
const rowSchema = z.object({ data: z.unknown() });

/** One broken row must not hide every other verdict. */
function parseForListing(row: unknown): Verdict | null {
  const parsed = verdictSchema.safeParse(rowSchema.parse(row).data);
  if (parsed.success) return parsed.data;
  logError("Skip unreadable verdict row", parsed.error);
  return null;
}

const parsedRows = (rows: readonly unknown[]) => rows.map(parseForListing).filter((verdict): verdict is Verdict => verdict !== null);

/**
 * Verdicts in Postgres, keyed by (token, reviewer_id). A change is one UPDATE ... WHERE version = $n,
 * as for invites, so two tabs of the same reviewer cannot overwrite each other unseen.
 */
export function createSupabaseVerdictRepository(client: SupabaseClient, options: SupabaseOptions): VerdictRepository {
  const table = tableName(options, "verdicts");

  async function listPage(from: number): Promise<readonly Verdict[]> {
    const { data, error } = await client.from(table).select("data").order("token").order("reviewer_id").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List verdicts", error);
    const page = parsedRows(data);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(from + PAGE_SIZE))];
  }

  async function create(verdict: Verdict): Promise<boolean> {
    const { error } = await client.from(table).insert({ token: checkedToken(verdict.token), reviewer_id: verdict.reviewer.id, data: verdict });
    if (isUniqueViolation(error)) return false;
    if (error !== null) throw supabaseError("Create verdict", error);
    return true;
  }

  async function replace(verdict: Verdict, expectedVersion: number): Promise<boolean> {
    const { data, error } = await client
      .from(table)
      .update({ data: verdict, updated_at: new Date().toISOString() })
      .eq("token", checkedToken(verdict.token))
      .eq("reviewer_id", verdict.reviewer.id)
      .eq("version", expectedVersion)
      .select("token");
    if (error !== null) throw supabaseError("Save verdict", error);
    return data.length === 1;
  }

  return {
    async listByToken(token) {
      const { data, error } = await client.from(table).select("data").eq("token", checkedToken(token)).order("created_at");
      if (error !== null) throw supabaseError("List verdicts of a submission", error);
      return parsedRows(data);
    },
    list: () => listPage(0),
    save(verdict, expectedVersion) {
      const valid = verdictSchema.parse(verdict);
      return expectedVersion === null ? create(valid) : replace(valid, expectedVersion);
    },
  };
}
