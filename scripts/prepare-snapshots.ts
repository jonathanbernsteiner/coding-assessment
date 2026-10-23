/**
 * Builds the sandbox snapshots hosting needs, without expiry, and prints their ids:
 *   WORKSPACE_SNAPSHOT_ID  candidate workspace: challenge repo, Python env, AI CLIs, VS Code
 *   MEDIA_SNAPSHOT_ID      clip cutting: ffmpeg and ffprobe
 * Set them on the Vercel project. Rebuild the workspace one whenever challenge/ or workspace/ changes.
 *
 *   pnpm snapshots              both (needs VERCEL_OIDC_TOKEN in .env.local: `vercel env pull`)
 *   pnpm snapshots workspace    only the workspace one; `media` only the media one
 */
import { z } from "zod";
import { prepareMediaSnapshot } from "../lib/transcription/media-sandbox.ts";
import { errorMessage } from "../lib/log.ts";
import { prepareSnapshot } from "../workspace/prepare-snapshot.ts";

const NEVER_EXPIRES = 0;
const whichSchema = z.enum(["all", "workspace", "media"]);
const BUILDERS = {
  workspace: { name: "WORKSPACE_SNAPSHOT_ID", build: () => prepareSnapshot({ expirationMs: NEVER_EXPIRES }) },
  media: { name: "MEDIA_SNAPSHOT_ID", build: () => prepareMediaSnapshot() },
} as const;

async function main(): Promise<void> {
  const which = whichSchema.parse(process.argv[2] ?? "all");
  const builders = which === "all" ? [BUILDERS.workspace, BUILDERS.media] : [BUILDERS[which]];
  const ids = await Promise.all(builders.map(({ build }) => build()));
  builders.forEach(({ name }, index) => console.log(`${name}=${ids[index]}`));
}

main().catch((error: unknown) => {
  console.error(`Could not prepare the snapshots.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
