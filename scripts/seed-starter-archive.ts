/**
 * Stores a seed challenge's repo folder as its starter archive on the hosted app and queues a new
 * workspace image (lib/services/seed-starter-archive.ts says why). Run once per seed challenge, and
 * with --replace whenever challenges/<id>/starter changes:
 *
 *   pnpm challenges:seed-archive library-loans
 *   pnpm challenges:seed-archive library-loans --replace
 *
 * The snapshot cron of the deployed app builds the queued image; until it is ready, boots start
 * from WORKSPACE_SNAPSHOT_ID_<ID>.
 */
import { readStarterFolder } from "../lib/challenges/starter-source.ts";
import { archiveSeedStarter } from "../lib/services/seed-starter-archive.ts";
import { hostedStores } from "../e2e-preview/hosted.ts";

const REPLACE_FLAG = "--replace";

function parseArgs(argv: readonly string[]): { readonly challengeId: string; readonly replace: boolean } {
  const [challengeId, ...flags] = argv;
  if (challengeId === undefined || challengeId === "" || challengeId.startsWith("-")) throw new Error(`Name the challenge: pnpm challenges:seed-archive <id> [${REPLACE_FLAG}]`);
  const unknown = flags.filter((flag) => flag !== REPLACE_FLAG);
  if (unknown.length > 0) throw new Error(`Unknown option ${unknown.join(", ")}; the only one is ${REPLACE_FLAG}`);
  return { challengeId, replace: flags.includes(REPLACE_FLAG) };
}

async function main(): Promise<void> {
  const { challengeId, replace } = parseArgs(process.argv.slice(2));
  const stores = hostedStores();
  const result = await archiveSeedStarter({ challenges: stores.challenges, artifacts: stores.artifacts, readFolder: readStarterFolder, now: () => new Date() }, challengeId, { replace });
  process.stdout.write(`Stored ${result.files} files (${result.bytes} bytes) of ${result.challengeId} at ${result.key}; a new workspace image is queued.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed archive failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
