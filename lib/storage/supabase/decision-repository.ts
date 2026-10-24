import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { type DecisionRecord, decisionRecordSchema } from "../../decisions/schema.ts";
import { logError } from "../../log.ts";
import { checkedToken } from "../checked-token.ts";
import type { DecisionRepository } from "../decision-repository.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "./client.ts";

const PAGE_SIZE = 1_000;
const rowSchema = z.object({ data: z.unknown() });

/** One broken row must not hide every other decision. */
function parseForListing(row: unknown): DecisionRecord | null {
  const parsed = decisionRecordSchema.safeParse(rowSchema.parse(row).data);
  if (parsed.success) return parsed.data;
  logError("Skip unreadable decision row", parsed.error);
  return null;
}

const parsedRows = (rows: readonly unknown[]) => rows.map(parseForListing).filter((record): record is DecisionRecord => record !== null);

/**
 * Decisions in Postgres, keyed by token. A change is one UPDATE ... WHERE version = $n, as for
 * verdicts, so two tabs cannot overwrite each other unseen.
 */
export function createSupabaseDecisionRepository(client: SupabaseClient, options: SupabaseOptions): DecisionRepository {
  const table = tableName(options, "decisions");

  async function listPage(from: number): Promise<readonly DecisionRecord[]> {
    const { data, error } = await client.from(table).select("data").order("token").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List decisions", error);
    const page = parsedRows(data);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(from + PAGE_SIZE))];
  }

  async function create(record: DecisionRecord): Promise<boolean> {
    const { error } = await client.from(table).insert({ token: checkedToken(record.token), data: record });
    if (isUniqueViolation(error)) return false;
    if (error !== null) throw supabaseError("Create decision", error);
    return true;
  }

  async function replace(record: DecisionRecord, expectedVersion: number): Promise<boolean> {
    const { data, error } = await client
      .from(table)
      .update({ data: record, updated_at: new Date().toISOString() })
      .eq("token", checkedToken(record.token))
      .eq("version", expectedVersion)
      .select("token");
    if (error !== null) throw supabaseError("Save decision", error);
    return data.length === 1;
  }

  return {
    async get(token) {
      const { data, error } = await client.from(table).select("data").eq("token", checkedToken(token)).maybeSingle();
      if (error !== null) throw supabaseError("Read the decision of a submission", error);
      if (data === null) return null;
      return decisionRecordSchema.parse(rowSchema.parse(data).data);
    },
    list: () => listPage(0),
    save(record, expectedVersion) {
      const valid = decisionRecordSchema.parse(record);
      return expectedVersion === null ? create(valid) : replace(valid, expectedVersion);
    },
  };
}
