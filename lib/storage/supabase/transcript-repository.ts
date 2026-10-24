import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { inviteTokenSchema } from "../../invite/schema.ts";
import { logError } from "../../log.ts";
import { type TranscriptRecord, transcriptRecordSchema } from "../../transcription/record.ts";
import type { TranscriptRepository } from "../transcript-repository.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "./client.ts";

const PAGE_SIZE = 1_000;
const rowSchema = z.object({ data: z.unknown(), revision: z.uuid() });

interface StoredRecord {
  readonly record: TranscriptRecord;
  readonly revision: string;
}

function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

function parseRow(row: unknown): StoredRecord {
  const { data, revision } = rowSchema.parse(row);
  return { record: transcriptRecordSchema.parse(data), revision };
}

/** One broken row must not hide every other candidate's transcripts. */
function parseForListing(row: unknown): TranscriptRecord | null {
  try {
    return parseRow(row).record;
  } catch (error: unknown) {
    logError("Skip unreadable transcript row", error);
    return null;
  }
}

/**
 * Transcript records in Postgres. Each write sets a fresh revision; claim() reads the record,
 * asks `canReplace`, and writes only WHERE revision is still the one it read (or inserts when
 * there was none, which the primary key lets only one writer do). finish() writes only WHERE
 * run_id still names the run.
 */
export function createSupabaseTranscriptRepository(client: SupabaseClient, options: SupabaseOptions): TranscriptRepository {
  const table = tableName(options, "transcripts");
  const columns = "data, revision";
  const rowOf = (record: TranscriptRecord) => ({
    data: transcriptRecordSchema.parse(record),
    revision: randomUUID(),
    updated_at: new Date().toISOString(),
  });

  async function read(token: string): Promise<StoredRecord | null> {
    const { data, error } = await client.from(table).select(columns).eq("token", checkedToken(token)).maybeSingle();
    if (error !== null) throw supabaseError("Read transcript", error);
    return data === null ? null : parseRow(data);
  }

  async function insertNew(next: TranscriptRecord): Promise<boolean> {
    const { error } = await client.from(table).insert({ token: checkedToken(next.token), ...rowOf(next) });
    if (isUniqueViolation(error)) return false;
    if (error !== null) throw supabaseError("Create transcript", error);
    return true;
  }

  async function updateWhere(next: TranscriptRecord, column: "revision" | "run_id", value: string): Promise<boolean> {
    const { data, error } = await client.from(table).update(rowOf(next)).eq("token", checkedToken(next.token)).eq(column, value).select("token");
    if (error !== null) throw supabaseError("Save transcript", error);
    return data.length === 1;
  }

  async function listPage(from: number): Promise<readonly TranscriptRecord[]> {
    const { data, error } = await client.from(table).select(columns).order("token").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List transcripts", error);
    const page = data.map(parseForListing).filter((record): record is TranscriptRecord => record !== null);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(from + PAGE_SIZE))];
  }

  return {
    get: async (token) => (await read(token))?.record ?? null,
    list: () => listPage(0),
    async claim(next, canReplace) {
      const current = await read(next.token);
      if (!canReplace(current?.record ?? null)) return false;
      return current === null ? insertNew(next) : updateWhere(next, "revision", current.revision);
    },
    finish: (next) => updateWhere(next, "run_id", next.runId),
    async delete(token) {
      const { error } = await client.from(table).delete().eq("token", checkedToken(token));
      if (error !== null) throw supabaseError("Delete transcript", error);
    },
  };
}
