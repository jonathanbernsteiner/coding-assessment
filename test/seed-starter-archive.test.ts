/** Seed starter archive: the repo folder of a seed challenge, dot folders included, becomes its archive; boots and image builds read it. */
import { describe, expect, it } from "vitest";
import { createStarterSource, readStarterFolder } from "../lib/challenges/starter-source.ts";
import { checkStarterZip, type StarterFile } from "../lib/challenges/starter-zip.ts";
import { archiveSeedStarter, zipOfStarterFiles } from "../lib/services/seed-starter-archive.ts";
import { createTestContext, type TestContext } from "./helpers.ts";

const FILES: readonly StarterFile[] = [
  { path: "README.md", content: Buffer.from("# Library Loans\n"), mode: 0o644 },
  { path: ".github/workflows/ci.yml", content: Buffer.from("name: ci\n"), mode: 0o644 },
  { path: "scripts/run.sh", content: Buffer.from("#!/bin/sh\n"), mode: 0o755 },
];

const depsOf = (ctx: TestContext, files: readonly StarterFile[] = FILES) => ({
  challenges: ctx.deps.challenges,
  artifacts: ctx.deps.artifacts,
  readFolder: async () => files,
  now: ctx.clock.now,
});

const byPath = (files: readonly StarterFile[]) => [...files].sort((left, right) => left.path.localeCompare(right.path)).map((file) => [file.path, file.content.toString("utf8"), file.mode]);

describe("seed starter archive", () => {
  it("stores every file of the folder, the dot folder and the modes included, and queues a new image", async () => {
    const ctx = await createTestContext();
    try {
      const before = await ctx.deps.challenges.get("library-loans");
      const result = await archiveSeedStarter(depsOf(ctx), "library-loans");
      expect(result).toMatchObject({ challengeId: "library-loans", files: 3, key: "starters/library-loans/starter.zip" });
      const after = await ctx.deps.challenges.get("library-loans");
      expect(after).toMatchObject({ starterArchive: { key: "starters/library-loans/starter.zip", root: "" }, snapshotState: "pending", snapshotError: null, version: before.version + 1 });
      const read = await createStarterSource(ctx.deps.artifacts).read(after);
      expect(byPath(read)).toEqual(byPath(FILES));
    } finally {
      await ctx.cleanup();
    }
  });

  it("refuses a second run and a challenge that does not exist, storing nothing", async () => {
    const ctx = await createTestContext();
    try {
      await archiveSeedStarter(depsOf(ctx), "library-loans");
      await expect(archiveSeedStarter(depsOf(ctx), "library-loans")).rejects.toThrow(/already reads its starter/);
      await expect(archiveSeedStarter(depsOf(ctx), "nope")).rejects.toThrow(/There is no challenge nope/);
      expect(await ctx.deps.artifacts.getStarter("nope")).toBeNull();
    } finally {
      await ctx.cleanup();
    }
  });

  it("stores a changed folder again with replace, over the same key, and queues a new image", async () => {
    const ctx = await createTestContext();
    try {
      await archiveSeedStarter(depsOf(ctx), "library-loans");
      const built = { ...(await ctx.deps.challenges.get("library-loans")), snapshotId: "snap_old", snapshotState: "ready" as const };
      expect(await ctx.deps.challenges.save({ ...built, version: built.version + 1 }, built.version)).toBe(true);
      const before = await ctx.deps.challenges.get("library-loans");
      const withNotes = [...FILES, { path: "NOTES.md", content: Buffer.alloc(0), mode: 0o644 }];
      const result = await archiveSeedStarter(depsOf(ctx, withNotes), "library-loans", { replace: true });
      expect(result).toMatchObject({ files: 4, key: "starters/library-loans/starter.zip" });
      const after = await ctx.deps.challenges.get("library-loans");
      expect(after).toMatchObject({ snapshotState: "pending", snapshotId: "snap_old", version: before.version + 1, starterArchive: { key: "starters/library-loans/starter.zip", bytes: result.bytes } });
      const read = await createStarterSource(ctx.deps.artifacts).read(after);
      expect(byPath(read)).toEqual(byPath(withNotes));
    } finally {
      await ctx.cleanup();
    }
  });

  it("refuses a folder the zip check would cut, storing nothing", async () => {
    const ctx = await createTestContext();
    try {
      const withVenv = [...FILES, { path: ".venv/bin/python", content: Buffer.from("x"), mode: 0o755 }];
      await expect(archiveSeedStarter(depsOf(ctx, withVenv), "library-loans")).rejects.toThrow(/kept 3 of 4 files/);
      expect(await ctx.deps.artifacts.getStarter("library-loans")).toBeNull();
      expect((await ctx.deps.challenges.get("library-loans")).starterArchive).toBeNull();
    } finally {
      await ctx.cleanup();
    }
  });

  it("zips the real Library Loans folder with the empty NOTES.md the README asks for", async () => {
    const files = await readStarterFolder("library-loans");
    expect(files.find((file) => file.path === "NOTES.md")?.content.byteLength).toBe(0);
    const zipped = checkStarterZip(zipOfStarterFiles(files)).files;
    expect(byPath(zipped)).toEqual(byPath(files));
  });
});
