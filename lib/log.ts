import { errorMessage } from "../workspace/error-message.ts";

export { errorMessage };

/** Characters of a token kept in the log: enough to find the invite, never enough to open the link. */
const HINT_LENGTH = 8;

/** The start of a token, enough to find an invite in the logs without leaking the link. */
export const tokenHint = (token: string): string => token.slice(0, HINT_LENGTH);
const HINT_MARK = "…";
/** Longest text one log line carries; a huge error body is cut, never scanned whole. */
const MAX_LOG_CHARS = 8_000;
/** How deep `cause` chains are followed. */
const MAX_CAUSE_DEPTH = 3;
/** A query string or fragment of a URL: signed URLs carry their JWT here. */
const URL_QUERY = /(\bhttps?:\/\/[^\s?#"'<>]*)[?#][^\s"'<>]*/giu;
/** A JWT (a signed Storage URL's token, a Supabase key). */
const JWT = /\beyJ[\w-]{4,}\.[\w-]{4,}\.[\w-]{4,}/gu;
/** A candidate's link token (64 hex) or any other long hex secret, as a whole word or path segment. */
const LONG_HEX = /\b[0-9a-f]{32,}\b/giu;

const hint = (secret: string) => `${tokenHint(secret)}${HINT_MARK}`;

/**
 * The text with what could open a candidate's link or a stored file taken out: URL query strings
 * and fragments (signed URLs), JWTs, and long hex tokens (kept as an 8 character hint). Pure.
 */
function sanitizeLogText(text: string): string {
  return text
    .slice(0, MAX_LOG_CHARS)
    .replace(URL_QUERY, (_, base: string) => `${base}?${HINT_MARK}`)
    .replace(JWT, `eyJ${HINT_MARK}`)
    .replace(LONG_HEX, hint);
}

function plainText(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** The error as text: its stack (message and file:line frames) and its causes, or a plain object's JSON. */
function describeError(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return plainText(error);
  const own = error.stack ?? `${error.name}: ${error.message}`;
  if (error.cause === undefined || depth >= MAX_CAUSE_DEPTH) return own;
  return `${own}\n  cause: ${describeError(error.cause, depth + 1)}`;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : plainText(error));

/**
 * Server side error log with the step it happened in. Never shown to candidates. Logs a sanitised
 * text, never the error object: Supabase and fetch errors can carry storage URLs with the
 * candidate's link token in their path and a signed token in their query.
 */
export function logError(context: string, error: unknown): void {
  console.error(sanitizeLogText(`[assessment] ${context}: ${messageOf(error)}`), `\n${sanitizeLogText(describeError(error))}`);
}

/**
 * A line printed as it is, without the [assessment] mark: the local outbox's mail and STORAGE_DEBUG's
 * Supabase round trips, which scripts/speed/bench.ts reads by their own "[supabase]" start.
 */
export function logLine(line: string): void {
  console.info(line);
}

/** A line for the server log about a change the team made (who changed what). Never shown to candidates. */
export function logInfo(line: string): void {
  console.info(`[assessment] ${line}`);
}

/**
 * A warning: something is off that the page already says in words (a stored blob that is no
 * archive). Kept out of the error log so real failures stay visible.
 */
export function logWarning(context: string, error: unknown): void {
  console.warn(sanitizeLogText(error === null ? `[assessment] ${context}` : `[assessment] ${context}: ${messageOf(error)}`));
}
