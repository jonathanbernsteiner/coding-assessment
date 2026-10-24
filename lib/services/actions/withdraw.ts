/** "Mark as withdrawn": the record stays, the board and the lists hide it, the candidate's link stops working. */
import type { AdminDeps } from "../../admin/deps.ts";
import { ADMIN_MESSAGES, AdminError } from "../../admin/errors.ts";
import { updateInvite, withVersion } from "../../admin/update.ts";
import type { Invite } from "../../invite/schema.ts";
import { stageOf } from "../../invite/stage.ts";

/** Only for candidates who started (a not started one is removed instead). A reason is required. */
export async function markWithdrawn(deps: Pick<AdminDeps, "invites" | "now">, token: string, reason: string): Promise<Invite> {
  const { after } = await updateInvite(deps, token, (invite) => {
    if (invite.withdrawn !== null) throw new AdminError(ADMIN_MESSAGES.withdrawn);
    if (stageOf(invite) === "not_started") throw new AdminError(ADMIN_MESSAGES.withdrawNotStarted);
    return withVersion(invite, { withdrawn: { at: deps.now().toISOString(), reason } });
  });
  return after;
}
