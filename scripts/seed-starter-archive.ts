/**
 * Stores a seed challenge's repo folder as its starter archive on the hosted app and queues a new
 * workspace image (lib/services/seed-starter-archive.ts says why). Run once per seed challenge:
 *
 *   pnpm challenges:seed-archive library-loans
 */
import { readStarterFolder } from "../lib/challenges/starter-source.ts";
import { archiveSeedStarter } from "../lib/services/seed-starter-archive.ts";
import { hostedStores } from "../e2e-preview/hosted.ts";

async function main(): Promise<void> {
  const challengeId = process.argv[2];
  if (challengeId === undefined || challengeId === "") throw new Error("Name the challenge: pnpm challenges:seed-archive <id>");
  const stores = hostedStores();
  const result = await archiveSeedStarter({ challenges: stores.challenges, artifacts: stores.artifacts, readFolder: readStarterFolder, now: () => new Date() }, challengeId);
  process.stdout.write(`Stored ${result.files} files (${result.bytes} bytes) of ${result.challengeId} at ${result.key}; a new workspace image is queued.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed archive failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
