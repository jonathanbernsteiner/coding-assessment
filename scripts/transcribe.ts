/**
 * Cuts and transcribes one candidate's walkthrough again, replacing the stored clips and
 * transcripts. Needs ffmpeg and OPENAI_API_KEY in .env.local.
 *
 *   pnpm transcribe <invite token>
 */
import { loadConfig } from "../lib/config.ts";
import { inviteTokenSchema } from "../lib/invite/schema.ts";
import { errorMessage } from "../lib/log.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { createTranscriptionDeps } from "../lib/server/transcription-context.ts";
import { transcribeWalkthrough } from "../lib/services/transcription.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import type { TranscriptRecord } from "../lib/transcription/record.ts";

const USAGE = "Usage: pnpm transcribe <invite token>";

function summary(record: TranscriptRecord): string {
  const counts = Object.entries(Object.groupBy(record.questions, (answer) => answer.status)).map(([status, answers]) => `${answers?.length ?? 0} ${status}`);
  return `Status: ${record.status} (${counts.join(", ") || "no answers"})${record.error === null ? "" : `\n${record.error}`}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const token = inviteTokenSchema.safeParse(args[0]);
  if (args.length !== 1 || !token.success) throw new Error(USAGE);

  const config = loadConfig();
  console.log(`Cutting the answers and transcribing them with ${config.transcription.transcribeModel}…`);
  const { record } = await transcribeWalkthrough(createTranscriptionDeps(config, createLocalStores(config.dataDir)), token.data, "force");
  console.log(summary(record));
  console.log(`Review: ${new URL(`/r/${reviewIdFor(token.data)}?tab=video`, config.appBaseUrl).toString()}`);
  if (record.status !== "ready") process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(`Could not transcribe.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
