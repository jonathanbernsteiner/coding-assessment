import { inviteTokenSchema } from "../invite/schema.ts";

/** Tokens become file names and filters, so anything but 64 hex characters is refused before any storage call. */
export function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}
