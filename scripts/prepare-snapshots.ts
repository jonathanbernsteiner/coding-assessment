/**
 * Builds the sandbox snapshots hosting needs, without expiry, and prints their env lines:
 *   WORKSPACE_SNAPSHOT_ID_<ID>  one per challenge: its starter repo, Python env, AI CLIs, VS Code
 *   MEDIA_SNAPSHOT_ID           clip cutting: ffmpeg and ffprobe
 * Set them on the Vercel project. Rebuild a challenge's snapshot whenever challenges/<id>/starter
 * or workspace/ changes.
 *
 *   pnpm snapshots                         every challenge and media (needs VERCEL_OIDC_TOKEN)
 *   pnpm snapshots workspace               every challenge's workspace snapshot
 *   pnpm snapshots workspace library-loans   only that challenge's
 *   pnpm snapshots media                   only the media one
 */
import { z } from "zod";
import { CHALLENGE_SEEDS, seedOf } from "../lib/challenges/registry.ts";
import type { Challenge } from "../lib/challenges/schema.ts";
import { snapshotEnvName } from "../lib/config.ts";
import { prepareMediaSnapshot } from "../lib/transcription/media-sandbox.ts";
import { errorMessage } from "../lib/log.ts";
import { prepareSnapshot } from "../workspace/prepare-snapshot.ts";

const NEVER_EXPIRES = 0;
const whichSchema = z.enum(["all", "workspace", "media"]);

interface Builder {
  readonly name: string;
  readonly build: () => Promise<string>;
}

const workspaceBuilder = (challenge: Challenge): Builder => ({
  name: snapshotEnvName(challenge.id),
  build: () => prepareSnapshot(challenge, { expirationMs: NEVER_EXPIRES }),
});
const MEDIA_BUILDER: Builder = { name: "MEDIA_SNAPSHOT_ID", build: () => prepareMediaSnapshot() };

/** `workspace <id>` builds one challenge; an unknown id fails before any sandbox starts. */
function buildersFor(argv: readonly string[]): readonly Builder[] {
  const which = whichSchema.parse(argv[0] ?? "all");
  const challenges = argv[1] === undefined ? CHALLENGE_SEEDS : [seedOf(argv[1])];
  const workspace = challenges.map(workspaceBuilder);
  if (which === "workspace") return workspace;
  if (which === "media") return [MEDIA_BUILDER];
  return [...workspace, MEDIA_BUILDER];
}

async function main(): Promise<void> {
  const builders = buildersFor(process.argv.slice(2));
  const ids = await Promise.all(builders.map(({ build }) => build()));
  builders.forEach(({ name }, index) => console.log(`${name}=${ids[index]}`));
}

main().catch((error: unknown) => {
  console.error(`Could not prepare the snapshots.\n${errorMessage(error)}`);
  process.exitCode = 1;
});
