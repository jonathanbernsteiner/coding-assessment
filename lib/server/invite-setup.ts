/** What a page needs to offer the one Invite dialog (components/admin/invite/invite-button.tsx): the live challenges of open roles and whether email goes out. */
import { inviteChoicesOf } from "../challenges/invite-choices.ts";
import type { ChallengeChoice } from "../challenges/schema.ts";
import { mailSetup } from "../mail/setup.ts";
import { reviewerStores } from "./review-page.ts";

export interface InviteSetup {
  readonly challenges: readonly ChallengeChoice[];
  readonly isMailReady: boolean;
}

/** Spread into `<InviteButton {...await loadInviteSetup()} />` on any reviewer page. */
export async function loadInviteSetup(): Promise<InviteSetup> {
  const stores = reviewerStores();
  const [challenges, roles] = await Promise.all([stores.challenges.list(), stores.roles.list()]);
  return { challenges: inviteChoicesOf(challenges, roles), isMailReady: mailSetup().isReady };
}
