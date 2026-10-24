/**
 * Prints a one-time setup link for the team's first owner (Jordan unless --email and --name say
 * otherwise): adds them as owner if they are not on the team, makes them owner if they are, and
 * replaces any older link. With .env.hosted.local present it writes to Supabase and prints the
 * hosted link; otherwise the local store. The link is the only copy: open it, set the password,
 * and from then on the shared REVIEWER_PASSWORD no longer logs in.
 *
 *   pnpm team:setup-owner
 *   pnpm team:setup-owner --email someone@example.org --name "Some One"
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { loadConfig } from "../lib/config.ts";
import { errorMessage } from "../lib/log.ts";
import { ownerSetupLink } from "../lib/team/bootstrap.ts";
import { addMemberFormSchema, firstIssue } from "../lib/team/forms.ts";
import { DEFAULT_SCRYPT_PARAMS } from "../lib/team/password.ts";
import { SETUP_LINK_HOURS } from "../lib/team/policy.ts";
import { createTeamStore } from "../lib/team/storage/stores.ts";

const FIRST_OWNER = { name: "Jordan Blake", email: "support@example.org" } as const;
const ownerSchema = addMemberFormSchema.pick({ name: true, email: true });
type Owner = z.infer<typeof ownerSchema>;

function ownerOf(argv: readonly string[]): Owner {
  const { values } = parseArgs({ args: [...argv], options: { email: { type: "string" }, name: { type: "string" } }, strict: true });
  const parsed = ownerSchema.safeParse({ name: values.name ?? FIRST_OWNER.name, email: values.email ?? FIRST_OWNER.email });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  return parsed.data;
}

const CHANGES = { added: "Added as owner", promoted: "Made owner", none: "Already owner" } as const;

async function main(): Promise<void> {
  const owner = ownerOf(process.argv.slice(2));
  const config = loadConfig();
  const deps = { store: createTeamStore(config.storage), now: () => new Date(), breakGlassPassword: config.reviewerPassword, passwordParams: DEFAULT_SCRYPT_PARAMS };
  const { member, link, change } = await ownerSetupLink(deps, owner, new URL(config.appBaseUrl).origin);
  console.log(`${CHANGES[change]}: ${member.name} <${member.email}> (${config.storage.backend} store)`);
  console.log(`One-time ${link.purpose} link, valid ${SETUP_LINK_HOURS} hours (until ${link.expiresAt}). Open it yourself; do not paste it anywhere:`);
  console.log(link.url);
}

main().catch((error: unknown) => {
  console.error(`Could not set up the owner.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
