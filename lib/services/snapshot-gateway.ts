/**
 * The seam the snapshot job builds workspace images through: Vercel Sandbox when hosted, a fake
 * when the storage is local (a laptop never builds real images). The fake's ids
 * carry a prefix so a boot never tries to start from one.
 */
import type { Challenge } from "../challenges/schema.ts";
import type { StarterSource } from "../challenges/starter-source.ts";

export interface SnapshotGateway {
  /** Builds the challenge's workspace image from its starter files and returns the snapshot id. Throws when the build fails. */
  build(challenge: Challenge, starter: StarterSource): Promise<string>;
}

const FAKE_SNAPSHOT_PREFIX = "fake-snapshot-";
const isFakeSnapshotId = (snapshotId: string): boolean => snapshotId.startsWith(FAKE_SNAPSHOT_PREFIX);

/**
 * The snapshot a boot starts from: the row's, once the job built it, else the env's
 * WORKSPACE_SNAPSHOT_ID_<ID> (Library Loans before the job ran). A fake id (local storage) never boots.
 */
export function snapshotIdFor(challenge: Pick<Challenge, "id" | "snapshotId" | "snapshotState">, envSnapshotIds: Readonly<Record<string, string>> | undefined): string | undefined {
  const built = challenge.snapshotState === "ready" && challenge.snapshotId !== null && !isFakeSnapshotId(challenge.snapshotId) ? challenge.snapshotId : undefined;
  return built ?? envSnapshotIds?.[challenge.id];
}

export interface FakeSnapshotGatewayOptions {
  /** Each build takes the next entry: an Error to throw, or undefined to succeed. */
  readonly failures?: readonly (Error | undefined)[];
}

/** Records every build; ids are fake-snapshot-<challenge id>-<n>. The starter is read so a broken archive fails here too. */
export function createFakeSnapshotGateway(options: FakeSnapshotGatewayOptions = {}) {
  const built: string[] = [];
  const gateway: SnapshotGateway = {
    async build(challenge, starter) {
      const failure = options.failures?.[built.length];
      built.push(challenge.id);
      if (failure) throw failure;
      await starter.read(challenge);
      return `${FAKE_SNAPSHOT_PREFIX}${challenge.id}-${built.length}`;
    },
  };
  return { gateway, built };
}

const NEVER_EXPIRES = 0;

/** Vercel Sandbox: what `pnpm snapshots workspace <id>` does, without expiry (workspace/prepare-snapshot.ts). */
export function createSandboxSnapshotGateway(): SnapshotGateway {
  return {
    async build(challenge, starter) {
      const { prepareSnapshot } = await import("../../workspace/prepare-snapshot.ts");
      return prepareSnapshot(challenge, { expirationMs: NEVER_EXPIRES, starter });
    },
  };
}
