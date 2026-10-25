import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { logError } from "../log.ts";
import { isUniqueViolation, supabaseError, type SupabaseOptions, tableName } from "../storage/supabase/client.ts";
import type { ChallengeRepository } from "./repository.ts";
import { type Challenge, challengeIdSchema, challengeSchema } from "./schema.ts";

const PAGE_SIZE = 1_000;

/** A row of the `challenges` table (supabase/migrations), one column per setting. */
const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  role: z.string(),
  time_limit_minutes: z.number(),
  deadline_days: z.number(),
  read_seconds: z.number(),
  readme: z.string(),
  transcription_hint: z.string(),
  questions: z.unknown(),
  created_on: z.string(),
  updated_at: z.string(),
  version: z.number(),
  snapshot_id: z.string().nullable(),
  snapshot_state: z.string(),
  snapshot_at: z.string().nullable(),
  snapshot_error: z.string().nullable(),
  starter_archive: z.unknown(),
  archived_at: z.string().nullable(),
  desktop_editors: z.boolean(),
});

const ROW_COLUMNS =
  "id, title, role, time_limit_minutes, deadline_days, read_seconds, readme, transcription_hint, questions, created_on, updated_at, version, " +
  "snapshot_id, snapshot_state, snapshot_at, snapshot_error, starter_archive, archived_at, desktop_editors";

const isoOrNull = (value: string | null) => (value === null ? null : new Date(value).toISOString());

function challengeOfRow(raw: unknown): Challenge {
  const row = rowSchema.parse(raw);
  return challengeSchema.parse({
    id: row.id,
    title: row.title,
    role: row.role,
    createdOn: row.created_on,
    timeLimitMinutes: row.time_limit_minutes,
    deadlineDays: row.deadline_days,
    readSeconds: row.read_seconds,
    readme: row.readme,
    transcriptionHint: row.transcription_hint,
    questions: row.questions,
    version: row.version,
    updatedAt: new Date(row.updated_at).toISOString(),
    snapshotId: row.snapshot_id,
    snapshotState: row.snapshot_state,
    snapshotAt: isoOrNull(row.snapshot_at),
    snapshotError: row.snapshot_error,
    starterArchive: row.starter_archive ?? null,
    archivedAt: isoOrNull(row.archived_at),
    desktopEditors: row.desktop_editors,
  });
}

function rowOf(challenge: Challenge) {
  return {
    id: challenge.id,
    title: challenge.title,
    role: challenge.role,
    time_limit_minutes: challenge.timeLimitMinutes,
    deadline_days: challenge.deadlineDays,
    read_seconds: challenge.readSeconds,
    readme: challenge.readme,
    transcription_hint: challenge.transcriptionHint,
    questions: challenge.questions,
    created_on: challenge.createdOn,
    updated_at: challenge.updatedAt,
    version: challenge.version,
    snapshot_id: challenge.snapshotId,
    snapshot_state: challenge.snapshotState,
    snapshot_at: challenge.snapshotAt,
    snapshot_error: challenge.snapshotError,
    starter_archive: challenge.starterArchive,
    archived_at: challenge.archivedAt,
    desktop_editors: challenge.desktopEditors,
  };
}

/** One broken row must not hide every other challenge. */
function parseForListing(raw: unknown): Challenge | null {
  try {
    return challengeOfRow(raw);
  } catch (error: unknown) {
    logError("Skip unreadable challenge row", error);
    return null;
  }
}

/** Challenge records in Postgres, keyed by id; a change is one UPDATE ... WHERE version = $expected. */
export function createSupabaseChallengeRepository(client: SupabaseClient, options: SupabaseOptions): ChallengeRepository {
  const table = tableName(options, "challenges");

  async function listPage(from: number): Promise<readonly Challenge[]> {
    const { data, error } = await client.from(table).select(ROW_COLUMNS).order("id").range(from, from + PAGE_SIZE - 1);
    if (error !== null) throw supabaseError("List challenges", error);
    const page = data.map(parseForListing).filter((challenge): challenge is Challenge => challenge !== null);
    return data.length < PAGE_SIZE ? page : [...page, ...(await listPage(from + PAGE_SIZE))];
  }

  async function create(challenge: Challenge): Promise<boolean> {
    const { error } = await client.from(table).insert(rowOf(challenge));
    if (isUniqueViolation(error)) return false;
    if (error !== null) throw supabaseError("Create challenge", error);
    return true;
  }

  async function replace(challenge: Challenge, expectedVersion: number): Promise<boolean> {
    const { data, error } = await client.from(table).update(rowOf(challenge)).eq("id", challenge.id).eq("version", expectedVersion).select("id");
    if (error !== null) throw supabaseError("Save challenge", error);
    return data.length === 1;
  }

  return {
    async get(id) {
      const { data, error } = await client.from(table).select(ROW_COLUMNS).eq("id", challengeIdSchema.parse(id)).maybeSingle();
      if (error !== null) throw supabaseError("Read challenge", error);
      return data === null ? null : challengeOfRow(data);
    },
    list: () => listPage(0),
    save(challenge, expectedVersion) {
      const valid = challengeSchema.parse(challenge);
      return expectedVersion === null ? create(valid) : replace(valid, expectedVersion);
    },
    async delete(id) {
      const { error } = await client.from(table).delete().eq("id", challengeIdSchema.parse(id));
      if (error !== null) throw supabaseError("Delete challenge", error);
    },
  };
}
