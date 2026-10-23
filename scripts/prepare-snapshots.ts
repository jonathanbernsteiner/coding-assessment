/**
 * Builds the two sandbox snapshots hosting needs, without expiry, and prints their ids:
 *   WORKSPACE_SNAPSHOT_ID  candidate workspace: challenge repo, Python env, AI CLIs, VS Code
 *   MEDIA_SNAPSHOT_ID      clip cutting: ffmpeg and ffprobe
 * Set both on the Vercel project. Rebuild the workspace one whenever challenge/ changes.
 *
 *   pnpm snapshots     (needs VERCEL_OIDC_TOKEN in .env.local: `vercel env pull`)
 */
import { prepareMediaSnapshot } from "../lib/transcription/media-sandbox.ts";
import { errorMessage } from "../lib/log.ts";
import { prepareSnapshot } from "../workspace/prepare-snapshot.ts";

const NEVER_EXPIRES = 0;

async function main(): Promise<void> {
  const [workspace, media] = await Promise.all([prepareSnapshot({ expirationMs: NEVER_EXPIRES }), prepareMediaSnapshot()]);
  console.log(`WORKSPACE_SNAPSHOT_ID=${workspace}`);
  console.log(`MEDIA_SNAPSHOT_ID=${media}`);
}

main().catch((error: unknown) => {
  console.error(`Could not prepare the snapshots.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
