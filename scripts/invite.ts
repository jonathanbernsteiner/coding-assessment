/**
 * Creates a candidate invite in the local store and prints the link. Sends no email.
 *
 *   pnpm invite "Ada Lovelace" ada@example.com
 */
import { ZodError } from "zod";
import { loadConfig } from "../lib/config.ts";
import { formatDeadline } from "../lib/invite/deadline.ts";
import { candidateLink } from "../lib/invite/new-invite.ts";
import { errorMessage } from "../lib/log.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { createLocalStores } from "../lib/storage/stores.ts";

const USAGE = 'Usage: pnpm invite "<name>" <email>';

function describeError(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("\n");
  }
  return errorMessage(error);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw new Error(USAGE);
  const [name, email] = args;

  const config = loadConfig();
  const { invites } = createLocalStores(config.dataDir);
  const invite = await createInvite({ invites, now: () => new Date() }, { name, email });

  console.log(`Invite for ${invite.name} <${invite.email}>`);
  console.log(`Deadline: ${formatDeadline(new Date(invite.deadline))}`);
  console.log(`Link: ${candidateLink(config.appBaseUrl, invite.token)}`);
}

main().catch((error: unknown) => {
  console.error(`Could not create the invite.\n${describeError(error)}`);
  process.exitCode = 1;
});
