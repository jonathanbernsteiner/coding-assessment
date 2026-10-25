/** The submitted repo reader opens every shape ever stored under repo.tar.gz, and says what a blob is when it is no archive. */
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { hasStatus } from "../lib/invite/schema.ts";
import { loadSubmittedFiles, loadSubmittedRepo } from "../lib/services/submitted-files.ts";
import { submitAssessment } from "../lib/services/submit.ts";
import { archiveShape, describeArchive } from "../lib/submission/archive.ts";
import { submittedFiles, UnreadableArchiveError } from "../lib/submission/files.ts";
import { ARCHIVE_TEXT } from "../lib/submission/texts.ts";
import { bootAndEnter, createTestContext, type TestContext } from "./helpers.ts";
import { storedZip } from "./zip-helpers.ts";

const BLOCK = 512;
const FILES = { "repo/NOTES.md": "# Notes\n", "repo/app/main.py": "print('hi')\n" };

/** A v7 style tar (no ustar magic): the reader has to trust the header checksum. */
function plainTar(files: Readonly<Record<string, string>>, withMagic: boolean): Buffer {
  const blocks = Object.entries(files).flatMap(([name, text]) => {
    const body = Buffer.from(text, "utf8");
    const header = Buffer.alloc(BLOCK, 0);
    header.write(name, 0, "utf8");
    header.write("0000644\0", 100, "ascii");
    header.write(body.length.toString(8).padStart(11, "0"), 124, "ascii");
    header.write("0", 156, "ascii");
    if (withMagic) header.write("ustar\0", 257, "ascii");
    header.fill(0x20, 148, 156);
    const sum = header.reduce((total, byte) => total + byte, 0);
    header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
    return [header, body, Buffer.alloc((BLOCK - (body.length % BLOCK)) % BLOCK)];
  });
  return Buffer.concat([...blocks, Buffer.alloc(2 * BLOCK)]);
}

const byName = (a: string, b: string) => a.localeCompare(b);
const PATHS = ["NOTES.md", "app/main.py"].toSorted(byName);
const paths = (buffer: Buffer) => submittedFiles(buffer).map((file) => file.path).toSorted(byName);

describe("archive shapes", () => {
  it("opens a gzip tar, the same gzipped twice, a plain tar with and without magic, and a zip", () => {
    const tar = plainTar(FILES, true);
    expect(paths(gzipSync(tar))).toEqual(PATHS);
    expect(paths(gzipSync(gzipSync(tar)))).toEqual(PATHS);
    expect(paths(tar)).toEqual(PATHS);
    expect(paths(plainTar(FILES, false))).toEqual(PATHS);
    expect(paths(storedZip([{ name: "repo/NOTES.md", content: "# Notes\n", mode: 0o644 }, { name: "repo/app/main.py", content: "x\n", mode: 0o644 }]))).toEqual(PATHS);
  });

  it("names what a blob is when it is no archive", () => {
    expect(archiveShape(Buffer.alloc(0))).toBe("empty");
    expect(describeArchive(Buffer.from("fake tarball bytes"))).toBe('a text starting with "fake tarball bytes", not an archive');
    expect(describeArchive(Buffer.from('{"statusCode":"404","error":"not_found"}'))).toBe(ARCHIVE_TEXT.shapes.json);
    expect(describeArchive(Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff]))).toBe("unknown bytes (00 01 02 03…), not an archive");
    expect(() => submittedFiles(Buffer.from("fake tarball bytes"))).toThrow(UnreadableArchiveError);
    expect(() => submittedFiles(Buffer.alloc(0))).toThrow(/empty file/);
  });
});

describe("the submitted repo of an invite", () => {
  let ctx: TestContext | undefined;
  afterEach(async () => {
    await ctx?.cleanup();
    ctx = undefined;
  });

  async function submitted(context: TestContext) {
    const { token } = await context.newInvite();
    await bootAndEnter(context.deps, token);
    const invite = await submitAssessment(context.deps, token, "candidate");
    if (!hasStatus(invite, "submitted")) throw new Error("not submitted");
    return invite;
  }

  it("is unreadable with the reason, never a crash, when the stored blob is no archive (the fake gateway's tarball)", async () => {
    ctx = await createTestContext();
    const repo = await loadSubmittedRepo(ctx.deps, await submitted(ctx));
    expect(repo).toEqual({ kind: "unreadable", reason: ARCHIVE_TEXT.notArchive('a text starting with "fake tarball bytes", not an archive') });
    expect(await loadSubmittedFiles(ctx.deps, await submitted(ctx))).toBeNull();
  });

  it("is unreadable and says so when the archive is gone from storage, and lists the files of a real one", async () => {
    ctx = await createTestContext();
    const invite = await submitted(ctx);
    await ctx.deps.artifacts.deleteAll(invite.token);
    expect(await loadSubmittedRepo(ctx.deps, invite)).toEqual({ kind: "unreadable", reason: ARCHIVE_TEXT.missing });
    await ctx.deps.artifacts.put(invite.token, "repo.tar.gz", gzipSync(plainTar(FILES, true)));
    const repo = await loadSubmittedRepo(ctx.deps, invite);
    expect(repo.kind).toBe("files");
    expect(repo.kind === "files" ? repo.files.map((file) => file.path).toSorted(byName) : []).toEqual(PATHS);
  });

  it("has nothing when the submit collected nothing", async () => {
    ctx = await createTestContext();
    const invite = await submitted(ctx);
    const none = { ...invite, state: { ...invite.state, submission: null } };
    expect(await loadSubmittedRepo(ctx.deps, none)).toEqual({ kind: "none" });
  });
});
