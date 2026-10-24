/**
 * The walkthrough IDE: a short-lived sandbox with the candidate's submitted repo (restored from the
 * stored tarball) in the same OpenVSCode as the workspace, embedded on the record page with
 * README.md and a terminal open. It is found again by a tag (a hash of the invite token, never the
 * token itself), so a reload or a second request reuses it; it stops when the walkthrough is
 * finished, and by itself after IDE_TIMEOUT_MS whatever happens.
 */
import { dirname } from "node:path";
import { Sandbox } from "@vercel/sandbox";
import { z } from "zod";
import type { Challenge } from "../lib/challenges/schema.ts";
import { repoDirOf } from "./config.ts";
import { errorMessage, runScript } from "./run-script.ts";
import { bootFreshSandbox, bootSandboxFromSnapshot, getSandbox, stopAfterFailure } from "./sandbox.ts";
import { installOpenVscode } from "./tools.ts";
import { newConnectionToken, startOpenVscode, workspaceUrl } from "./vscode.ts";
import { idePatchScript } from "./walkthrough-ide-patch.ts";

const MINUTE_MS = 60_000;
/** Explore minute plus 25:20 of questions, with room for reloads; the sandbox stops itself after this. */
export const IDE_TIMEOUT_MS = 35 * MINUTE_MS;
/** A tagged sandbox still without its info file after this is a start that died half way. */
export const IDE_START_STALLED_MS = 3 * MINUTE_MS;
/** The tag key the IDE sandboxes carry; the value is the invite's IDE key. */
export const IDE_TAG = "walkthrough-ide";
const IDE_INFO_PATH = "/tmp/walkthrough-ide.json";
const IDE_TARBALL_PATH = "/tmp/walkthrough-repo.tar.gz";
/** Workspace trust is the candidate's own code here: no trust question, no Restricted Mode. */
const IDE_SERVER_FLAGS = ["--disable-workspace-trust"] as const;
const ACTIVE_STATUSES: ReadonlySet<string> = new Set(["pending", "running"]);

export interface WalkthroughIde {
  readonly sandboxId: string;
  /** Opens the IDE. Holds the connection token: only for the candidate's own page. */
  readonly url: string;
}

export type IdeLookup = { readonly kind: "none" } | { readonly kind: "starting" } | { readonly kind: "ready"; readonly url: string };

export interface StartIdeOptions {
  /** The invite's IDE key (a hash of its token). */
  readonly key: string;
  /** The stored submission: gzip tar with one top folder, the repo. */
  readonly tarball: Buffer;
  /** The invite's challenge: where its repo goes and which file opens first. */
  readonly challenge: Pick<Challenge, "id" | "readme">;
  /** The challenge's workspace snapshot (OpenVSCode installed). Without it, OpenVSCode is installed first (slower). */
  readonly snapshotId?: string;
}

const ideInfoSchema = z.object({ url: z.url() });
const listedSchema = z.array(z.object({ name: z.string(), status: z.string(), createdAt: z.number() }));
type Listed = z.infer<typeof listedSchema>[number];

/** Everything but the snapshot's Python venv goes; the submission comes back with its .git. */
const restoreScript = (repoDir: string) => `
mkdir -p ${repoDir}
find ${repoDir} -mindepth 1 -maxdepth 1 ! -name .venv -exec rm -rf {} +
tar -xzf ${IDE_TARBALL_PATH} -C ${dirname(repoDir)}
rm -f ${IDE_TARBALL_PATH}
`;

async function bootIdeSandbox(key: string, snapshotId: string | undefined): Promise<Sandbox> {
  const tags = { [IDE_TAG]: key };
  if (snapshotId !== undefined) return bootSandboxFromSnapshot(snapshotId, IDE_TIMEOUT_MS, tags);
  const sandbox = await bootFreshSandbox(IDE_TIMEOUT_MS, tags);
  await installOpenVscode(sandbox).catch((error: unknown) => stopAfterFailure(sandbox, error));
  return sandbox;
}

async function restoreRepo(sandbox: Sandbox, tarball: Buffer, repoDir: string): Promise<void> {
  await sandbox.writeFiles([{ path: IDE_TARBALL_PATH, content: tarball }]).catch((error: unknown) => {
    throw new Error(`Copying the submitted repo (${tarball.byteLength} bytes) failed: ${errorMessage(error)}`, { cause: error });
  });
  await runScript(sandbox, "Restore the submitted repo", restoreScript(repoDir));
}

/** Boots the IDE, restores the repo, starts the editor and leaves the info file that marks it ready. */
export async function startWalkthroughIde({ key, tarball, challenge, snapshotId }: StartIdeOptions): Promise<WalkthroughIde> {
  const sandbox = await bootIdeSandbox(key, snapshotId);
  try {
    await restoreRepo(sandbox, tarball, repoDirOf(challenge.id));
    await runScript(sandbox, "Set up the walkthrough IDE", idePatchScript(challenge));
    const token = newConnectionToken();
    await startOpenVscode(sandbox, token, { challengeId: challenge.id, extraArgs: IDE_SERVER_FLAGS });
    const url = workspaceUrl(sandbox, token, challenge.id);
    await sandbox.writeFiles([{ path: IDE_INFO_PATH, content: Buffer.from(JSON.stringify({ url })) }]);
    return { sandboxId: sandbox.name, url };
  } catch (error: unknown) {
    return stopAfterFailure(sandbox, error);
  }
}

/** The key's sandboxes that are starting or running, newest first. */
async function activeIdeSandboxes(key: string): Promise<readonly Listed[]> {
  const paginator = await Sandbox.list({ tags: { [IDE_TAG]: key } }).catch((error: unknown) => {
    throw new Error(`Could not list walkthrough IDE sandboxes: ${errorMessage(error)}`, { cause: error });
  });
  // toArray() yields the sandboxes themselves, whatever its type says; parse instead of trusting it.
  const listed = listedSchema.parse(await paginator.toArray());
  return listed.filter((entry) => ACTIVE_STATUSES.has(entry.status)).toSorted((a, b) => b.createdAt - a.createdAt);
}

/** The link the start left in the sandbox; null while the start is still under way. */
async function readIdeUrl(sandboxId: string): Promise<string | null> {
  const sandbox = await getSandbox(sandboxId);
  const info = await sandbox.readFileToBuffer({ path: IDE_INFO_PATH }).catch((error: unknown) => {
    throw new Error(`Could not read the walkthrough IDE's link from ${sandboxId}: ${errorMessage(error)}`, { cause: error });
  });
  return info === null ? null : ideInfoSchema.parse(JSON.parse(info.toString("utf8"))).url;
}

async function stopIdeSandbox(sandboxId: string): Promise<void> {
  const sandbox = await getSandbox(sandboxId);
  await sandbox.stop().catch((error: unknown) => {
    throw new Error(`Could not stop walkthrough IDE ${sandboxId}: ${errorMessage(error)}`, { cause: error });
  });
}

/**
 * The key's IDE: ready with its link, still starting, or none. A start that stalled (its request
 * died before the editor was up) is stopped and counts as none, so the next request starts afresh.
 */
export async function findWalkthroughIde(key: string, now: number = Date.now()): Promise<IdeLookup> {
  const [newest] = await activeIdeSandboxes(key);
  if (newest === undefined) return { kind: "none" };
  const url = newest.status === "running" ? await readIdeUrl(newest.name) : null;
  if (url !== null) return { kind: "ready", url };
  if (now - newest.createdAt < IDE_START_STALLED_MS) return { kind: "starting" };
  await stopIdeSandbox(newest.name);
  return { kind: "none" };
}

/** The key's IDE sandboxes that are starting or running, newest first (tests read the terminal through them). */
export async function activeIdeSandboxIds(key: string): Promise<readonly string[]> {
  return (await activeIdeSandboxes(key)).map((entry) => entry.name);
}

/** Stops every running IDE sandbox of the key. Returns how many it stopped. */
export async function stopWalkthroughIdes(key: string): Promise<number> {
  const active = await activeIdeSandboxes(key);
  await Promise.all(active.map((entry) => stopIdeSandbox(entry.name)));
  return active.length;
}
