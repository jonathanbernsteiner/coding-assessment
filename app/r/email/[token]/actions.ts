"use server";

import { logError } from "../../../../lib/log.ts";
import { teamDeps } from "../../../../lib/server/team-context.ts";
import { confirmEmailChange } from "../../../../lib/team/email-change.ts";
import { TEAM_MESSAGES, TeamError } from "../../../../lib/team/errors.ts";

export type ConfirmEmailState = { readonly kind: "idle" } | { readonly kind: "done"; readonly email: string } | { readonly kind: "gone" } | { readonly kind: "error"; readonly message: string };

/** "Confirm new email", with the link's token bound by the page. The token is the only proof needed: it came to the new mailbox. */
export async function confirmEmailAction(token: string, _previous: ConfirmEmailState): Promise<ConfirmEmailState> {
  try {
    const member = await confirmEmailChange(teamDeps(), token);
    // Every login of the member ended in the store; the cookie is left alone, since changing it would
    // re-render this page, which by then (the link used) shows "no longer works" instead of the answer.
    if (member === null) return { kind: "gone" };
    return { kind: "done", email: member.email };
  } catch (error: unknown) {
    if (error instanceof TeamError) return { kind: "error", message: error.message };
    logError("Confirm a new login email", error);
    return { kind: "error", message: TEAM_MESSAGES.unexpected };
  }
}
