import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_VIEW_FILE_BYTES, submittedFiles } from "../lib/submission/files.ts";
import { readTar } from "../lib/submission/tar.ts";
import { buildTree, defaultFile, reviewFirstFiles } from "../lib/submission/tree.ts";

const run = promisify(execFile);
const LONG_PATH = `app/${"deeply_nested_folder/".repeat(6)}module.py`;
let folder = "";
let tarball = Buffer.alloc(0);

/** One GNU style header block, enough to test long names the way the sandbox's GNU tar writes them. */
function gnuHeader(name: string, size: number, flag: string): Buffer {
  const header = Buffer.alloc(512);
  header.write(name.slice(0, 99), 0, "utf8");
  header.write(size.toString(8).padStart(11, "0"), 124, "ascii");
  header.write(flag, 156, "ascii");
  header.write("ustar  \0", 257, "ascii");
  return header;
}

function padded(content: Buffer): Buffer {
  return Buffer.concat([content, Buffer.alloc((512 - (content.length % 512)) % 512)]);
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "assessment-tar-"));
  const repo = join(folder, "library-loans");
  const files: Record<string, string | Buffer> = {
    "README.md": "# Library Loans\n",
    "NOTES.md": "# Notes\n\nTwo indexes.\n",
    "app/main.py": "print('hi')\n",
    [LONG_PATH]: "x = 1\n",
    ".git/HEAD": "ref: refs/heads/main\n",
    ".venv/lib/site.py": "venv\n",
    "logo.png": Buffer.from([0x89, 0x50, 0x00, 0x47]),
    "uv.lock": "a".repeat(MAX_VIEW_FILE_BYTES + 1),
  };
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(repo, path, ".."), { recursive: true });
    await writeFile(join(repo, path), content);
  }
  const archive = join(folder, "repo.tar.gz");
  // bsdtar on macOS would add AppleDouble "._" files; the sandbox's GNU tar never does.
  const macFlags = process.platform === "darwin" ? ["--no-mac-metadata"] : [];
  await run("tar", [...macFlags, "-czf", archive, "-C", folder, "library-loans"]);
  tarball = await readFile(archive);
});
afterAll(() => rm(folder, { recursive: true, force: true }));

describe("submitted files", () => {
  it("lists the repo without .git and .venv, NOTES.md included", () => {
    const paths = submittedFiles(tarball).map((file) => file.path);
    expect(paths).toEqual(["NOTES.md", "README.md", "app/main.py", LONG_PATH, "logo.png", "uv.lock"].sort((a, b) => a.localeCompare(b)));
  });

  it("keeps text, and only lists binary and oversized files", () => {
    const byPath = new Map(submittedFiles(tarball).map((file) => [file.path, file]));
    expect(byPath.get("NOTES.md")?.content).toBe("# Notes\n\nTwo indexes.\n");
    expect(byPath.get("logo.png")).toMatchObject({ bytes: 4, content: null });
    expect(byPath.get("uv.lock")).toMatchObject({ bytes: MAX_VIEW_FILE_BYTES + 1, content: null });
  });

  it("reads GNU long names", () => {
    const longName = `library-loans/${LONG_PATH}`;
    const name = Buffer.from(`${longName}\0`);
    const body = Buffer.from("x = 1\n");
    const archive = Buffer.concat([
      gnuHeader("././@LongLink", name.length, "L"),
      padded(name),
      gnuHeader(longName, body.length, "0"),
      padded(body),
      Buffer.alloc(1024),
    ]);
    expect(readTar(archive)).toEqual([{ path: longName, type: "file", content: body }]);
    expect(submittedFiles(gzipSync(archive))).toEqual([{ path: LONG_PATH, bytes: body.length, content: "x = 1\n" }]);
  });

  it("refuses a cut off archive", () => {
    const archive = gunzipSync(tarball);
    expect(() => readTar(archive.subarray(0, 700))).toThrow(/cut off/);
  });
});

describe("file tree", () => {
  it("puts folders first and nests by path", () => {
    expect(buildTree(["README.md", "app/main.py", "app/core/report.py", "NOTES.md"])).toEqual([
      {
        kind: "folder",
        name: "app",
        path: "app",
        children: [
          { kind: "folder", name: "core", path: "app/core", children: [{ kind: "file", name: "report.py", path: "app/core/report.py" }] },
          { kind: "file", name: "main.py", path: "app/main.py" },
        ],
      },
      { kind: "file", name: "NOTES.md", path: "NOTES.md" },
      { kind: "file", name: "README.md", path: "README.md" },
    ]);
  });

  it("opens NOTES.md first, then the challenge's README", () => {
    const first = reviewFirstFiles("README.md");
    expect(defaultFile(["README.md", "NOTES.md"], first)).toBe("NOTES.md");
    expect(defaultFile(["app/x.py", "README.md"], first)).toBe("README.md");
    expect(defaultFile(["app/x.py", "docs/TASK.md"], reviewFirstFiles("docs/TASK.md"))).toBe("docs/TASK.md");
    expect(defaultFile([], first)).toBeNull();
  });
});
