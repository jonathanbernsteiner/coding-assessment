/**
 * Sets up the QA bot teammate ("Coding Assessment QA Bot", qa-bot@example.org, reviewer) the end-to-end runs, the
 * hosted e2e runs log in as, and writes its login to .env.local as
 * QA_BOT_EMAIL and QA_BOT_PASSWORD. With .env.hosted.local present it works on the hosted team
 * (Supabase), otherwise on the local store. Does nothing when the stored login already works,
 * unless --rotate. The password is never printed.
 *
 *   pnpm team:qa-bot             add the bot, or repair a login that no longer works
 *   pnpm team:qa-bot --rotate    a new password
 *
 * .env.local holds one bot password, for the hosted team the automated runs use; a local store
 * only with --local, so a local run never replaces the hosted password.
 */
import { parseArgs } from "node:util";
import { QA_BOT, QA_BOT_ENV } from "../e2e/reviewer-logins.ts";
import { loadConfig } from "../lib/config.ts";
import { errorMessage } from "../lib/log.ts";
import type { TeamDeps } from "../lib/team/deps.ts";
import { DEFAULT_SCRYPT_PARAMS } from "../lib/team/password.ts";
import { createTeamStore } from "../lib/team/storage/stores.ts";
import { setEnvVars } from "./env-file.ts";
import { isBotPassword, newBotPassword, setUpBot } from "./qa-bot.ts";

const ENV_FILE = ".env.local";
const ENV_COMMENT = "QA bot teammate (reviewer) for hosted e2e runs: pnpm team:qa-bot";

const say = (line: string) => process.stdout.write(`${line}\n`);

async function main(): Promise<void> {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { rotate: { type: "boolean", default: false }, local: { type: "boolean", default: false } }, strict: true });
  const config = loadConfig();
  if (config.storage.backend === "local" && !values.local) throw new Error(`No hosted team: .env.hosted.local is missing. The password in ${ENV_FILE} is for the hosted team; pass --local to set up the bot in the local store instead.`);
  const deps: TeamDeps = { store: createTeamStore(config.storage), now: () => new Date(), breakGlassPassword: config.reviewerPassword, passwordParams: DEFAULT_SCRYPT_PARAMS };
  const stored = process.env[QA_BOT_ENV.password];
  const where = `${config.storage.backend} team store`;
  if (!values.rotate && stored !== undefined && stored !== "" && (await isBotPassword(deps, stored))) {
    say(`${QA_BOT.name} <${QA_BOT.email}> already logs in with the password in ${ENV_FILE} (${where}). Nothing changed.`);
    return;
  }
  const password = newBotPassword();
  const member = await setUpBot(deps, password, new URL(config.appBaseUrl).origin);
  await setEnvVars(ENV_FILE, { [QA_BOT_ENV.email]: member.email, [QA_BOT_ENV.password]: password }, ENV_COMMENT);
  say(`${member.name} <${member.email}> is a ${member.role} with a new password (${where}); written to ${ENV_FILE} as ${QA_BOT_ENV.email} and ${QA_BOT_ENV.password}.`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Could not set up the QA bot.\n${errorMessage(error)}\n`);
  process.exitCode = 1;
});
