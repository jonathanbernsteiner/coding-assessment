/**
 * Creates a candidate invite and prints the link. Sends no email. `pnpm invite` writes to the
 * local store; `pnpm invite:hosted` to Supabase with the hosted link (.env.hosted.local).
 *
 *   pnpm invite "Ada Lovelace" ada@example.com                       (the default challenge, library-loans)
 *   pnpm invite "Ada Lovelace" ada@example.com --challenge library-loans
 */
import { ZodError } from "zod";
import { loadConfig } from "../lib/config.ts";
import { formatDeadline } from "../lib/invite/deadline.ts";
import { candidateLink } from "../lib/invite/new-invite.ts";
import { errorMessage } from "../lib/log.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { createStores } from "../lib/storage/stores.ts";
import { parseInviteArgs } from "./invite-args.ts";

function describeError(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("\n");
  }
  return errorMessage(error);
}

async function main(): Promise<void> {
  const input = parseInviteArgs(process.argv.slice(2));
  const config = loadConfig();
  const { invites, challenges } = createStores(config.storage);
  const invite = await createInvite({ invites, challenges, now: () => new Date() }, input);

  console.log(`Invite for ${invite.name} <${invite.email}> to ${invite.challengeId}`);
  console.log(`Deadline: ${formatDeadline(new Date(invite.deadline))}`);
  console.log(`Link: ${candidateLink(config.appBaseUrl, invite.token)}`);
}

main().catch((error: unknown) => {
  console.error(`Could not create the invite.\n${describeError(error)}`);
  process.exitCode = 1;
});
