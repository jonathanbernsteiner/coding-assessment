/** The review page's switcher: every other submitted candidate with the team's decision on them. Pure. */
import { DEFAULT_DECISION, type DecisionKey } from "../decisions/schema.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { reviewIdFor } from "../review/identity.ts";
import { isListed } from "./find.ts";

export interface SwitcherEntry {
  readonly reviewId: string;
  readonly name: string;
  readonly decision: DecisionKey;
  readonly href: string;
}

const submittedAtOf = (invite: Invite) => (hasStatus(invite, "submitted") ? Date.parse(invite.state.submittedAt) : 0);

/** The other submitted candidates, newest submission first; removed ones and test runs left out. */
export function switcherEntries(invites: readonly Invite[], decisions: ReadonlyMap<string, DecisionKey>, currentToken: string): readonly SwitcherEntry[] {
  return invites
    .filter((invite) => invite.token !== currentToken && isListed(invite) && hasStatus(invite, "submitted"))
    .toSorted((a, b) => submittedAtOf(b) - submittedAtOf(a))
    .map((invite) => {
      const reviewId = reviewIdFor(invite.token);
      return { reviewId, name: invite.name, decision: decisions.get(invite.token) ?? DEFAULT_DECISION, href: `/r/${reviewId}` };
    });
}
