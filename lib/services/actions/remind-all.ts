/** "Remind all": the invitation again, now, to the ticked candidates who have not started. */
import type { AdminDeps } from "../../admin/deps.ts";
import { resendInvitation } from "../../admin/manage.ts";
import { logError } from "../../log.ts";
import { tokenHint } from "../common.ts";

export interface RemindOutcome {
  readonly sent: number;
  readonly failed: number;
  /** The tokens whose email did not go out, for "Retry the failed ones from the row menu". */
  readonly failedTokens: readonly string[];
}

/** Sends to each token in turn; one refusal or failure does not stop the rest. */
export async function remindAll(deps: AdminDeps, tokens: readonly string[], origin: string): Promise<RemindOutcome> {
  const results = await Promise.allSettled(tokens.map((token) => resendInvitation(deps, token, origin)));
  const failedTokens = tokens.filter((token, index) => {
    const result = results[index];
    if (result?.status === "rejected") logError(`Remind invite ${tokenHint(token)}`, result.reason);
    return result?.status !== "fulfilled";
  });
  return { sent: tokens.length - failedTokens.length, failed: failedTokens.length, failedTokens };
}
