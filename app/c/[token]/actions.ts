"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { walkthroughPath } from "../../../lib/assessment.ts";
import { type Invite, inviteTokenSchema } from "../../../lib/invite/schema.ts";
import { logError } from "../../../lib/log.ts";
import { appContext } from "../../../lib/server/app-context.ts";
import type { Deps } from "../../../lib/services/deps.ts";
import { USER_MESSAGES, UserFacingError } from "../../../lib/services/errors.ts";
import { bootWorkspace, resetWorkspace, submitAssessment } from "../../../lib/services/index.ts";

/** What a button gets back: ok, or a message the candidate can read. */
export interface ActionResult {
  readonly ok: boolean;
  readonly message: string | null;
}

type Outcome = { readonly token: string; readonly invite: Invite } | { readonly error: string };

async function runForInvite(
  label: string,
  rawToken: unknown,
  work: (deps: Deps, token: string) => Promise<Invite>,
): Promise<Outcome> {
  const parsed = inviteTokenSchema.safeParse(rawToken);
  if (!parsed.success) return { error: USER_MESSAGES.invalidLink };
  try {
    return { token: parsed.data, invite: await work(appContext().deps, parsed.data) };
  } catch (error: unknown) {
    if (error instanceof UserFacingError) return { error: error.message };
    logError(`${label} action`, error);
    return { error: USER_MESSAGES.unexpected };
  }
}

/** Refreshes the candidate page and passes on an error the action left on the invite. */
function settle(outcome: Outcome): ActionResult {
  if ("error" in outcome) return { ok: false, message: outcome.error };
  refresh();
  const { state } = outcome.invite;
  const lastError = "lastError" in state ? state.lastError : null;
  return lastError === null ? { ok: true, message: null } : { ok: false, message: lastError };
}

export async function bootAction(token: string): Promise<ActionResult> {
  return settle(await runForInvite("Boot", token, bootWorkspace));
}

export async function resetAction(token: string): Promise<ActionResult> {
  return settle(await runForInvite("Reset", token, resetWorkspace));
}

export async function submitAction(token: string): Promise<ActionResult> {
  const outcome = await runForInvite("Submit", token, (deps, valid) => submitAssessment(deps, valid, "candidate"));
  if ("invite" in outcome && outcome.invite.state.status === "submitted") redirect(walkthroughPath(outcome.token));
  return settle(outcome);
}
