import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { storageFetch } from "./debug-fetch.ts";

/** The private bucket the migration creates (supabase/migrations). */
/** Postgres hands back timestamptz as `2026-10-23T19:36:00.123+00:00`; the schemas want ISO with Z. */
export const isoOf = (value: string): string => new Date(value).toISOString();
export const isoOrNull = (value: string | null): string | null => (value === null ? null : isoOf(value));

export const DEFAULT_BUCKET = "coding-assessment";
/** Postgres: duplicate key value violates a unique constraint. */
const UNIQUE_VIOLATION = "23505";
/** Storage's code for a missing object. A missing bucket (NoSuchBucket) is a setup error, never "not stored". */
const MISSING_OBJECT_CODE = "NoSuchKey";

export interface SupabaseOptions {
  readonly url: string;
  /** Server only. Bypasses RLS; the tables and bucket allow nothing to any other key. */
  readonly serviceRoleKey: string;
  /** Put before every table name. Empty for the app; tests use a throwaway prefix. */
  readonly tablePrefix?: string;
  readonly bucket?: string;
}

/** A client for one request. Cheap: nothing here opens a connection or keeps a session. */
export function createServiceClient(options: SupabaseOptions): SupabaseClient {
  return createClient(options.url, options.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: storageFetch },
  });
}

export function tableName(options: SupabaseOptions, base: "invites" | "transcripts" | "verdicts" | "decisions" | "invite_events" | "settings" | "challenges" | "roles" | "ai_prompts"): string {
  return `${options.tablePrefix ?? ""}${base}`;
}

/** Wraps a Supabase error with the step it happened in; the original stays as the cause. */
export function supabaseError(step: string, error: { readonly message: string }): Error {
  return new Error(`${step}: ${error.message}`, { cause: error });
}

export function isUniqueViolation(error: { readonly code?: string } | null): boolean {
  return error?.code === UNIQUE_VIOLATION;
}

const storageErrorShape = z.object({ code: z.string() });

/** True when Storage says the object does not exist. */
export function isMissingObject(error: unknown): boolean {
  const parsed = storageErrorShape.safeParse(error);
  return parsed.success && parsed.data.code === MISSING_OBJECT_CODE;
}
