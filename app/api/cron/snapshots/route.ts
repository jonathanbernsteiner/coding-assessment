import { createStarterSource } from "../../../../lib/challenges/starter-source.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { runCronJob } from "../../../../lib/server/cron.ts";
import { createFakeSnapshotGateway, createSandboxSnapshotGateway } from "../../../../lib/services/snapshot-gateway.ts";
import { runSnapshotJob } from "../../../../lib/services/snapshot-job.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export const dynamic = "force-dynamic";
/** One image per call: the starter repo, Python env, AI CLIs and VS Code installed, then the snapshot taken. */
export const maxDuration = 800;

/** Builds the workspace image of the next pending challenge (vercel.json, every 15 minutes). Local storage uses the fake gateway: no real image is built from a laptop. */
export async function GET(request: Request): Promise<Response> {
  const config = loadConfig();
  const stores = createStores(config.storage);
  const snapshots = config.storage.backend === "local" ? createFakeSnapshotGateway().gateway : createSandboxSnapshotGateway();
  return runCronJob(request, config, "Snapshot job", () => runSnapshotJob({ challenges: stores.challenges, snapshots, starter: createStarterSource(stores.artifacts), now: () => new Date() }));
}
