import { logError } from "../log.ts";
import { tokenHint } from "../services/common.ts";
import {
  InviteNotFoundError,
  USER_MESSAGES,
  WalkthroughClosedError,
  WalkthroughConflictError,
} from "../services/errors.ts";

export const HTTP_BAD_REQUEST = 400;
export const HTTP_NOT_FOUND = 404;
export const HTTP_CONFLICT = 409;
export const HTTP_TOO_LARGE = 413;
const HTTP_SERVER_ERROR = 500;

/** The JSON shape every walkthrough route answers with on failure; the browser shows `error`. */
export function failure(status: number, error: string): Response {
  return Response.json({ ok: false, error }, { status });
}

/**
 * Maps a service error to a response. 4xx tells the browser to stop and reload, 5xx to retry.
 * Conflict reasons and unexpected errors go to the server log only.
 */
export function errorResponse(context: string, token: string, error: unknown): Response {
  if (error instanceof InviteNotFoundError) return failure(HTTP_NOT_FOUND, error.message);
  if (error instanceof WalkthroughConflictError) {
    logError(`${context} for invite ${tokenHint(token)} refused: ${error.reason}`, error);
    return failure(HTTP_CONFLICT, error.message);
  }
  if (error instanceof WalkthroughClosedError) return failure(HTTP_CONFLICT, error.message);
  logError(`${context} for invite ${tokenHint(token)}`, error);
  return failure(HTTP_SERVER_ERROR, USER_MESSAGES.unexpected);
}
