/**
 * Fills the candidate history from the timestamps the invites and transcripts already store.
 * Safe to run again: facts already in the history are skipped.
 *
 *   pnpm history:backfill          (the local store)
 *   pnpm history:backfill:hosted   (Supabase, .env.hosted.local)
 */
import { loadConfig } from "../lib/config.ts";
import { backfillHistory } from "../lib/history/backfill.ts";
import { errorMessage } from "../lib/log.ts";
import { createStores } from "../lib/storage/stores.ts";

async function main(): Promise<void> {
  const config = loadConfig();
  const result = await backfillHistory(createStores(config.storage));
  process.stdout.write(`Backfilled ${result.added} history events for ${result.invites} invites (${config.storage.backend}).\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Could not backfill the history.\n${errorMessage(error)}\n`);
  process.exitCode = 1;
});
