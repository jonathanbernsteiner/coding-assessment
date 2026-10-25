/** The snapshot job's state machine with the fake gateway: pending → building → ready or failed, Retry, stalled claims, and what a boot uses. */
import { describe, expect, it } from "vitest";
import { createStarterSource } from "../lib/challenges/starter-source.ts";
import { createFakeSnapshotGateway, snapshotIdFor } from "../lib/services/snapshot-gateway.ts";
import { BUILD_STALLED_MS, isDue, queueSnapshot, runSnapshotJob, summarizeBuildError } from "../lib/services/snapshot-job.ts";
import { snapshotChipOf } from "../lib/challenges/snapshot-view.ts";
import { createChallengeFromUpload } from "../lib/services/challenge-upload.ts";
import { createTestContext, type TestContext } from "./helpers.ts";
import { starterZip } from "./zip-helpers.ts";

const depsOf = (ctx: TestContext, fake: ReturnType<typeof createFakeSnapshotGateway>) => ({ challenges: ctx.deps.challenges, snapshots: fake.gateway, starter: createStarterSource(ctx.deps.artifacts), now: ctx.clock.now });

describe("the snapshot job", () => {
  it("builds the next pending challenge through the gateway and stores the id as ready", async () => {
    const ctx = await createTestContext();
    try {
      const fake = createFakeSnapshotGateway();
      expect((await ctx.deps.challenges.get("library-loans")).snapshotState).toBe("pending");
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: "library-loans", failed: null });
      const built = await ctx.deps.challenges.get("library-loans");
      expect(built).toMatchObject({ snapshotState: "ready", snapshotId: "fake-snapshot-library-loans-1", snapshotError: null, version: 3 });
      expect(snapshotChipOf(built)).toMatchObject({ label: "Workspace ready", tone: "good", canRetry: false });
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: null, failed: null });
      expect(fake.built).toEqual(["library-loans"]);
    } finally {
      await ctx.cleanup();
    }
  });

  it("records a failed build with its error, and Retry queues it again", async () => {
    const ctx = await createTestContext();
    try {
      const fake = createFakeSnapshotGateway({ failures: [new Error("uv sync failed: no pyproject.toml\nmore"), undefined] });
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: null, failed: "library-loans" });
      const failed = await ctx.deps.challenges.get("library-loans");
      expect(failed).toMatchObject({ snapshotState: "failed", snapshotId: null, snapshotError: "uv sync failed: no pyproject.toml (more)" });
      expect(snapshotChipOf(failed)).toMatchObject({ label: "Image failed", tone: "bad", hint: "uv sync failed: no pyproject.toml (more)", canRetry: true });
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: null, failed: null });
      expect(await queueSnapshot(ctx.deps.challenges, failed, ctx.clock.now())).toBe(true);
      expect(snapshotChipOf(await ctx.deps.challenges.get("library-loans"))).toMatchObject({ label: "Preparing workspace image…", tone: "caution" });
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: "library-loans", failed: null });
    } finally {
      await ctx.cleanup();
    }
  });

  it("claims a challenge so a second run skips it, and takes a stalled claim again", async () => {
    const ctx = await createTestContext();
    try {
      const current = await ctx.deps.challenges.get("library-loans");
      const claimed = { ...current, snapshotState: "building" as const, snapshotAt: ctx.clock.now().toISOString(), version: current.version + 1 };
      expect(await ctx.deps.challenges.save(claimed, current.version)).toBe(true);
      expect(isDue(claimed, ctx.clock.now())).toBe(false);
      const fake = createFakeSnapshotGateway();
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: null, failed: null });
      ctx.clock.advance(BUILD_STALLED_MS);
      expect(isDue(claimed, ctx.clock.now())).toBe(true);
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 1, built: "library-loans", failed: null });
      expect(isDue({ ...claimed, snapshotState: "pending", archivedAt: ctx.clock.now().toISOString() }, ctx.clock.now())).toBe(false);
    } finally {
      await ctx.cleanup();
    }
  });

  it("keeps the snapshot state when a Configuration save lands during the build", async () => {
    const ctx = await createTestContext();
    try {
      const fake = createFakeSnapshotGateway();
      const racing = {
        ...fake.gateway,
        async build(challenge: Parameters<typeof fake.gateway.build>[0], starter: Parameters<typeof fake.gateway.build>[1]) {
          const current = await ctx.deps.challenges.get("library-loans");
          await ctx.deps.challenges.save({ ...current, readSeconds: 15, version: current.version + 1 }, current.version);
          return fake.gateway.build(challenge, starter);
        },
      };
      expect(await runSnapshotJob({ ...depsOf(ctx, fake), snapshots: racing })).toEqual({ checked: 1, built: "library-loans", failed: null });
      expect(await ctx.deps.challenges.get("library-loans")).toMatchObject({ snapshotState: "ready", readSeconds: 15 });
    } finally {
      await ctx.cleanup();
    }
  });

  it("builds an uploaded challenge from its archive, and a boot takes the row's snapshot before the env's", async () => {
    const ctx = await createTestContext();
    try {
      const uploaded = await createChallengeFromUpload({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now }, { zip: starterZip("other"), fileName: "other.zip", roleTitle: "Software Engineer" });
      const fake = createFakeSnapshotGateway();
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 2, built: "library-loans", failed: null });
      expect(await runSnapshotJob(depsOf(ctx, fake))).toEqual({ checked: 2, built: "other", failed: null });
      const built = await ctx.deps.challenges.get("other");
      expect(built.snapshotId).toBe("fake-snapshot-other-2");
      // A fake id never boots: the env's snapshot, else a slow install.
      expect(snapshotIdFor(built, { other: "snap_env" })).toBe("snap_env");
      expect(snapshotIdFor(built, undefined)).toBeUndefined();
      expect(snapshotIdFor({ ...built, snapshotId: "snap_real" }, { other: "snap_env" })).toBe("snap_real");
      expect(snapshotIdFor(uploaded, { other: "snap_env" })).toBe("snap_env");
    } finally {
      await ctx.cleanup();
    }
  });

  it("summarizes a build error as its step and the command's last line", () => {
    expect(summarizeBuildError(new Error("Install Python 3.12 environment: exited with code 2\nwarning: x\nerror: No `project.version` found\n"))).toBe("Install Python 3.12 environment: exited with code 2 (error: No `project.version` found)");
    expect(summarizeBuildError(new Error("one line"))).toBe("one line");
    expect(summarizeBuildError("")).toBe("The build failed.");
    expect(summarizeBuildError(new Error(`${"a".repeat(600)}`)).length).toBe(500);
  });
});
