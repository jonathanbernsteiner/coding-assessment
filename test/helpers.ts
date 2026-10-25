import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Invite } from "../lib/invite/schema.ts";
import { MINUTE_MS } from "../lib/invite/timer.ts";
import { bootWorkspace } from "../lib/services/boot.ts";
import type { Deps } from "../lib/services/deps.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { enterWorkspace } from "../lib/services/enter.ts";
import type { RoleCatalog } from "../lib/roles/store.ts";
import type { TranscriptRepository } from "../lib/storage/transcript-repository.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { type CollectedWork, type WorkspaceCapture, type WorkspaceGateway, WorkspaceGoneError } from "../lib/workspace-gateway.ts";

export const TIME_LIMIT_MS = 30 * MINUTE_MS;
export const START = new Date("2026-10-23T16:00:00.000Z");
export const NOTES = "# Notes\n\nThe search code exists twice.\n";
export const GIT_LOG = "abc1234 notes\n436c545 starter\n";
export const TARBALL = Buffer.from("fake tarball bytes");
/** The fake gateway's AI session archive; undefined packs none (the candidate used no tool). */
export type FakeAiSessions = Buffer | null;

/** A clock that only moves when the test says so. */
export function createClock(start: Date = START) {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

export interface FakeGatewayOptions {
  readonly createDelayMs?: number;
  /** Each create() takes the next entry: an Error to throw, or undefined to succeed. */
  readonly createFailures?: readonly (Error | undefined)[];
  readonly collectFailures?: readonly (Error | undefined)[];
  readonly keepAliveFailures?: readonly (Error | undefined)[];
  readonly authorizeFailures?: readonly (Error | undefined)[];
  readonly notes?: string | null;
  /** What collect() hands back as the repo tarball; the fixtures pass a real gzip tar, unit tests keep the marker bytes. */
  readonly tarball?: Buffer;
  /** False: workspaces come up without SSH, as from a snapshot made before desktop editors. */
  readonly hasSsh?: boolean;
  /** What collect() packs as the AI session archive; null (the default) means no session file existed. */
  readonly aiSessions?: FakeAiSessions;
  /** What collect() and capture() read as Live activity's text (lib/capture/script.ts); left out by default. */
  readonly activity?: string;
  /** Each capture() takes the next entry: an Error to throw, or undefined to answer with `activity`. */
  readonly captureFailures?: readonly (Error | undefined)[];
}

export const fakeSsh = (sandboxId: string) => ({
  bridgeUrl: `wss://${sandboxId}-ssh.example.test/bridge-secret`,
  hostKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl",
});

/** Records every sandbox call; sandbox ids are sbx-1, sbx-2, ... */
export function createFakeGateway(options: FakeGatewayOptions = {}) {
  const created: string[] = [];
  const stopped: string[] = [];
  /** The notice each stop printed in the workspace's terminals, in stop order (null: none). */
  const notices: (string | null)[] = [];
  const collected: string[] = [];
  const keptAlive: { sandboxId: string; until: string }[] = [];
  const authorized: { sandboxId: string; publicKey: string }[] = [];
  const captured: string[] = [];
  let createCalls = 0;

  const gateway: WorkspaceGateway = {
    async create() {
      const failure = options.createFailures?.[createCalls];
      createCalls += 1;
      if (options.createDelayMs) await sleep(options.createDelayMs);
      if (failure) throw failure;
      const sandboxId = `sbx-${created.length + 1}`;
      created.push(sandboxId);
      const ssh = options.hasSsh === false ? null : fakeSsh(sandboxId);
      return { sandboxId, url: `https://${sandboxId}.example.test/?tkn=secret`, ssh };
    },
    async collect(sandboxId): Promise<CollectedWork> {
      const failure = options.collectFailures?.[collected.length];
      collected.push(sandboxId);
      if (failure) throw failure;
      return { notes: options.notes === undefined ? NOTES : options.notes, gitLog: GIT_LOG, tarball: options.tarball ?? TARBALL, aiSessions: options.aiSessions ?? null, ...(options.activity === undefined ? {} : { activity: options.activity }) };
    },
    async capture(sandboxId): Promise<WorkspaceCapture> {
      const failure = options.captureFailures?.[captured.length];
      captured.push(sandboxId);
      if (failure) throw failure;
      return { text: options.activity ?? "", aiSessions: options.aiSessions ?? null, aiSessionsError: null };
    },
    async stop(sandboxId, notice) {
      stopped.push(sandboxId);
      notices.push(notice ?? null);
    },
    async keepAlive(sandboxId, until) {
      const failure = options.keepAliveFailures?.[keptAlive.length];
      keptAlive.push({ sandboxId, until: until.toISOString() });
      if (failure) throw failure;
    },
    async authorizeKey(sandboxId, publicKey) {
      const failure = options.authorizeFailures?.[authorized.length];
      authorized.push({ sandboxId, publicKey });
      if (failure) throw failure;
    },
  };
  return { gateway, created, stopped, notices, collected, keptAlive, authorized, captured };
}

export const gone = () => new WorkspaceGoneError("Sandbox sbx-1 is stopped, its files are gone");

export interface TestContext {
  readonly deps: Deps;
  readonly transcripts: TranscriptRepository;
  readonly roles: RoleCatalog;
  readonly dataDir: string;
  readonly clock: ReturnType<typeof createClock>;
  readonly fake: ReturnType<typeof createFakeGateway>;
  readonly cleanup: () => Promise<void>;
  readonly newInvite: () => Promise<Invite>;
}

export async function createTestContext(options: FakeGatewayOptions = {}): Promise<TestContext> {
  const dataDir = await mkdtemp(join(tmpdir(), "assessment-test-"));
  const clock = createClock();
  const fake = createFakeGateway(options);
  const stores = createLocalStores(dataDir);
  const deps: Deps = { ...stores, workspaces: fake.gateway, now: clock.now, timeLimitMsOf: () => TIME_LIMIT_MS };
  return {
    deps,
    transcripts: stores.transcripts,
    roles: stores.roles,
    dataDir,
    clock,
    fake,
    cleanup: () => rm(dataDir, { recursive: true, force: true }),
    newInvite: () => createInvite(deps, { name: "Ada Lovelace", email: "ada@example.com" }),
  };
}

/** The same repository, except save() throws whenever `shouldFail` says so for the invite being saved. */
export function failingSaves(deps: Deps, shouldFail: (next: Invite) => boolean): Deps {
  const { invites } = deps;
  return {
    ...deps,
    invites: {
      ...invites,
      save: async (next, expectedVersion) => {
        if (shouldFail(next)) throw new Error("storage unavailable");
        return invites.save(next, expectedVersion);
      },
    },
  };
}

/** Boots, then enters the workspace (the first entry starts the clock): where most flows begin. */
export async function bootAndEnter(deps: Deps, token: string): Promise<Invite> {
  await bootWorkspace(deps, token);
  return enterWorkspace(deps, token);
}
