/** Reading PostgREST answers for the team store: a Supabase error throws with the step it happened in. */
import { supabaseError } from "../../storage/supabase/client.ts";

type SupabaseFailure = { readonly message: string } | null;

export function failIf(step: string, error: SupabaseFailure): void {
  if (error !== null) throw supabaseError(step, error);
}

/** The rows a select (or a write with .select()) returned. */
export function rowsOf<T>(step: string, { data, error }: { readonly data: T[] | null; readonly error: SupabaseFailure }): T[] {
  failIf(step, error);
  if (data === null) throw new Error(`${step}: no rows came back`);
  return data;
}

/** The one row a .maybeSingle() read returned, or null. */
export function rowOf<T>(step: string, { data, error }: { readonly data: T | null; readonly error: SupabaseFailure }): T | null {
  failIf(step, error);
  return data;
}

/** The count a head select returned. */
export function countOf(step: string, { count, error }: { readonly count: number | null; readonly error: SupabaseFailure }): number {
  failIf(step, error);
  if (count === null) throw new Error(`${step}: no count came back`);
  return count;
}
