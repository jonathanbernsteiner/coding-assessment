"use server";

import type { NewInviteEvent } from "../../../lib/history/events.ts";
import { inviteTokenSchema } from "../../../lib/invite/schema.ts";
import { logError } from "../../../lib/log.ts";
import { adminContext } from "../../../lib/server/admin-context.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";

export interface LoggedResult {
  readonly ok: boolean;
}

/** The board's Copy invite link runs in the browser; this records it in the candidate's history. */
export async function linkCopiedAction(rawToken: unknown): Promise<LoggedResult> {
  const reviewer = await currentReviewer();
  const token = inviteTokenSchema.safeParse(rawToken);
  if (reviewer === null || !token.success) return { ok: false };
  const { deps, events } = adminContext(reviewer);
  try {
    const invite = await deps.invites.findByToken(token.data);
    if (invite === null || invite.removedAt !== null) return { ok: false };
    const at = deps.now().toISOString();
    const event: NewInviteEvent = { token: invite.token, type: "link_copied", key: `link_copied:${at}`, at, actor: reviewer };
    return { ok: (await events.append([event])) === 1 };
  } catch (error: unknown) {
    logError("Log a copied invite link", error);
    return { ok: false };
  }
}
