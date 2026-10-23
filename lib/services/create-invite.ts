import { buildInvite } from "../invite/new-invite.ts";
import { type Invite, newInviteInputSchema } from "../invite/schema.ts";
import type { Deps } from "./deps.ts";

/** Validates name and email, then stores a fresh invite. Throws a ZodError for bad input. */
export async function createInvite(deps: Pick<Deps, "invites" | "now">, input: unknown): Promise<Invite> {
  const invite = buildInvite(newInviteInputSchema.parse(input), deps.now());
  await deps.invites.create(invite);
  return invite;
}
