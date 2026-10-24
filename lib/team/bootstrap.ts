import type { TeamDeps } from "./deps.ts";
import { createMember } from "./members.ts";
import { hasPassword, type TeamMember } from "./schema.ts";
import { type IssuedLink, issueLink } from "./setup-links.ts";

export interface OwnerInput {
  readonly name: string;
  /** Trimmed and lower case. */
  readonly email: string;
}

export interface OwnerSetup {
  readonly member: TeamMember;
  readonly link: IssuedLink;
  /** What changed in the team. */
  readonly change: "added" | "promoted" | "none";
}

/** "setup" without a password, "reset" with one. Rerunning replaces the older link. */
export async function ownerSetupLink(deps: TeamDeps, input: OwnerInput, origin: string): Promise<OwnerSetup> {
  const existing = await deps.store.members.findByEmail(input.email);
  const member = existing ?? (await createMember(deps, { ...input, role: "owner" }));
  const isPromoted = member.role !== "owner";
  if (isPromoted && !(await deps.store.members.update(member.id, { role: "owner" }))) throw new Error(`${input.email} disappeared while being made owner`);
  const owner: TeamMember = { ...member, role: "owner" };
  const link = await issueLink(deps, owner, hasPassword(owner) ? "reset" : "setup", origin);
  return { member: owner, link, change: existing === null ? "added" : isPromoted ? "promoted" : "none" };
}
