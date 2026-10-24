/** What every company action does first: the session check, the context, and the error line it shows. */
import { refresh } from "next/cache";
import { ADMIN_MESSAGES, AdminError } from "../../../lib/admin/errors.ts";
import type { Actor } from "../../../lib/history/actor.ts";
import { inviteTokenSchema } from "../../../lib/invite/schema.ts";
import { logError } from "../../../lib/log.ts";
import { type AdminContext, adminContext } from "../../../lib/server/admin-context.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";
import { requestOrigin } from "../../../lib/server/request-origin.ts";

/** What a card menu action gets back: ok with a line to show, or why not. */
export type AdminResult = { readonly ok: true; readonly message: string } | { readonly ok: false; readonly message: string };

export const failure = (message: string) => ({ ok: false, message }) as const;

/** Session check, then the work (logged as done by the reviewer, who is handed in); an AdminError's text is shown, anything else is logged. */
export async function guarded<T>(label: string, work: (context: AdminContext, reviewer: Actor) => Promise<T>): Promise<T | { readonly ok: false; readonly message: string }> {
  const reviewer = await currentReviewer();
  if (reviewer === null) return failure(ADMIN_MESSAGES.loggedOut);
  try {
    const result = await work(adminContext(reviewer), reviewer);
    refresh();
    return result;
  } catch (error: unknown) {
    if (error instanceof AdminError) return failure(error.message);
    logError(`${label} action`, error);
    return failure(ADMIN_MESSAGES.unexpected);
  }
}

export const originOf = (context: AdminContext) => requestOrigin(context.config.appBaseUrl);

export function tokenOf(raw: unknown): string | null {
  const parsed = inviteTokenSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
