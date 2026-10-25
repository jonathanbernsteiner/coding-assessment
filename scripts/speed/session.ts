/**
 * Prints a reviewer session cookie for the QA bot on the team store the env points at (local JSON
 * or the hosted tables), so the speed harness can fetch admin pages with curl or fetch.
 *
 *   STORAGE_BACKEND=supabase node --env-file-if-exists=.env.local scripts/speed/session.ts
 */
import { loadConfig } from "../../lib/config.ts";
import { QA_BOT_ENV } from "../../e2e/reviewer-logins.ts";
import { REVIEWER_COOKIE } from "../../lib/server/reviewer-auth.ts";
import { DEFAULT_SCRYPT_PARAMS } from "../../lib/team/password.ts";
import { startSession } from "../../lib/team/session.ts";
import { createTeamStore } from "../../lib/team/storage/stores.ts";

async function main(): Promise<void> {
  const email = process.env[QA_BOT_ENV.email];
  if (email === undefined || email === "") throw new Error(`${QA_BOT_ENV.email} is not set`);
  const config = loadConfig();
  const store = createTeamStore(config.storage);
  const member = await store.members.findByEmail(email.trim().toLowerCase());
  if (member === null) throw new Error(`${email} is not on the team of the ${config.storage.backend} store`);
  const cookie = await startSession({ store, now: () => new Date(), breakGlassPassword: config.reviewerPassword, passwordParams: DEFAULT_SCRYPT_PARAMS }, member);
  console.log(`${REVIEWER_COOKIE}=${cookie}`);
}

await main();
