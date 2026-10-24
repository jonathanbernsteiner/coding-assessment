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
const ENV_COMMENT = "QA bot teammate (reviewer) for the Preview e2e and Production smoke: pnpm team:qa-bot";

const say = (line: string) => process.stdout.write(`${line}\n`);

async function main(): Promise<void> {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { rotate: { type: "boolean", default: false } }, strict: true });
  const config = loadConfig();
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
