/** Direct upload: begin signs or declines, finish reads the zip back from the upload folder, checks it and moves it under the challenge; refusals leave nothing behind. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { phaseLabel, percentOf, putFailureMessage } from "../components/admin/challenges/upload-client.ts";
import { SNAPSHOT_DETAILS, snapshotChipOf } from "../lib/challenges/snapshot-view.ts";
import { beginDirectUpload, finishDirectUpload, UPLOAD_MESSAGES } from "../lib/services/challenge-upload.ts";
import { uploadKey } from "../lib/storage/artifact-store.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { starterZip, storedZip } from "./zip-helpers.ts";

const ROLE = "Software Engineer";
const UPLOAD_ID = "0123456789abcdef0123456789abcdef";
const depsOf = (ctx: TestContext) => ({ challenges: ctx.deps.challenges, roles: ctx.roles, artifacts: ctx.deps.artifacts, now: ctx.clock.now });

/** What the browser's PUT leaves behind, written by hand: the local store signs nothing. */
async function dropUpload(ctx: TestContext, zip: Buffer): Promise<void> {
  const path = join(ctx.dataDir, ...uploadKey(UPLOAD_ID).split("/"));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, zip);
}

describe("direct challenge upload", () => {
  it("begin checks the fields and the size, and the local store declines to sign", async () => {
    const ctx = await createTestContext();
    try {
      expect(await beginDirectUpload(ctx.deps.artifacts, { fileName: "x.zip", roleTitle: ROLE, bytes: 1_000 })).toBeNull();
      await expect(beginDirectUpload(ctx.deps.artifacts, { fileName: "x.zip", roleTitle: ROLE, bytes: 60 * 1024 * 1024 })).rejects.toThrow(/over 50 MB/);
      await expect(beginDirectUpload(ctx.deps.artifacts, { fileName: "x.tar", roleTitle: ROLE, bytes: 10 })).rejects.toThrow(UPLOAD_MESSAGES.fileName);
      // Begin refuses no role; whether the role exists is checked when the upload finishes.
      await expect(beginDirectUpload(ctx.deps.artifacts, { fileName: "x.zip", roleTitle: " ", bytes: 10 })).rejects.toThrow(UPLOAD_MESSAGES.role);
    } finally {
      await ctx.cleanup();
    }
  });

  it("finish moves the uploaded zip under the challenge and registers it with the defaults", async () => {
    const ctx = await createTestContext();
    try {
      await dropUpload(ctx, starterZip("Direct one"));
      const challenge = await finishDirectUpload(depsOf(ctx), UPLOAD_ID, { fileName: "direct.zip", roleTitle: ROLE, title: "" });
      expect(challenge).toMatchObject({ id: "direct-one", title: "Direct one", role: ROLE, snapshotState: "pending", starterArchive: { key: "starters/direct-one/starter.zip", root: "Direct one/" } });
      expect(challenge.starterArchive?.bytes).toBe(starterZip("Direct one").length);
      expect(await ctx.deps.artifacts.getStarter("direct-one")).toEqual(starterZip("Direct one"));
      expect(await ctx.deps.artifacts.getUpload(UPLOAD_ID)).toBeNull();
      expect(await ctx.deps.challenges.get("direct-one")).toEqual(challenge);
    } finally {
      await ctx.cleanup();
    }
  });

  it("finish refuses a missing or bad upload with the uploader's sentence and removes what was there", async () => {
    const ctx = await createTestContext();
    try {
      await expect(finishDirectUpload(depsOf(ctx), UPLOAD_ID, { fileName: "a.zip", roleTitle: ROLE, title: "" })).rejects.toThrow(UPLOAD_MESSAGES.missing);
      await expect(finishDirectUpload(depsOf(ctx), "not-an-id", { fileName: "a.zip", roleTitle: ROLE, title: "" })).rejects.toThrow(UPLOAD_MESSAGES.missing);
      await dropUpload(ctx, storedZip([{ name: "x.txt", content: "x" }]));
      await expect(finishDirectUpload(depsOf(ctx), UPLOAD_ID, { fileName: "a.zip", roleTitle: ROLE, title: "" })).rejects.toThrow(/README\.md/);
      expect(await ctx.deps.artifacts.getUpload(UPLOAD_ID)).toBeNull();
      expect((await ctx.deps.challenges.list()).map((challenge) => challenge.id)).toEqual(["library-loans"]);
    } finally {
      await ctx.cleanup();
    }
  });

  it("words the phases and the PUT failures", () => {
    expect(phaseLabel({ kind: "uploading", percent: 42 })).toBe("Uploading… 42 %");
    expect(phaseLabel({ kind: "checking" })).toBe("Checking the zip…");
    expect(phaseLabel({ kind: "creating" })).toBe("Creating the assessment…");
    expect(percentOf(5, 10)).toBe(50);
    expect(percentOf(11, 10)).toBe(100);
    expect(percentOf(1, 0)).toBe(0);
    expect(putFailureMessage(413)).toMatch(/too big/);
    expect(putFailureMessage(500)).toBe("The upload stopped with HTTP 500. Try again.");
  });

  it("says beside the image chip what is going on", () => {
    const base = { snapshotError: null, snapshotAt: START.toISOString() };
    expect(snapshotChipOf({ ...base, snapshotState: "pending" }, START)).toMatchObject({ label: "Preparing workspace image…", detail: SNAPSHOT_DETAILS.queued, isInProgress: true, canRetry: false });
    expect(snapshotChipOf({ ...base, snapshotState: "building" }, new Date(START.getTime() + 3 * 60_000))).toMatchObject({ detail: "Building for 3 min.", isInProgress: true });
    expect(snapshotChipOf({ ...base, snapshotState: "building" }, START)).toMatchObject({ detail: "Building now." });
    expect(snapshotChipOf({ ...base, snapshotState: "ready" }, START)).toMatchObject({ label: "Workspace ready", detail: null, isInProgress: false });
    expect(snapshotChipOf({ snapshotState: "failed", snapshotError: "uv sync failed", snapshotAt: null }, START)).toMatchObject({ label: "Image failed", hint: "uv sync failed", detail: SNAPSHOT_DETAILS.failed("uv sync failed"), canRetry: true, isInProgress: false });
  });
});
