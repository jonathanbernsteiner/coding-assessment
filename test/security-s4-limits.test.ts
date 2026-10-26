/**
 * What a candidate's workspace hands the server is capped at every step (pack, read, unpack, parse), and the
 * download zip's names never leave the folder the reviewer unzips to. The pack script runs for real (bash
 * and the local tar).
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Sandbox } from "@vercel/sandbox";
import { afterEach, describe, expect, it } from "vitest";
import { buildAiPromptsRecord, sessionFilesOf } from "../lib/ai-prompts/record.ts";
import { MAX_MESSAGE_CHARS } from "../lib/ai-prompts/schema.ts";
import { parseAiderChatHistory } from "../lib/ai-prompts/parse/aider.ts";
import { jsonLines } from "../lib/ai-prompts/parse/common.ts";
import { readZipEntries } from "../lib/challenges/zip.ts";
import { safeZipPath, submissionZip } from "../lib/review/download.ts";
import { archiveEntries, UnreadableArchiveError } from "../lib/submission/archive.ts";
import { MAX_AI_LOG_BYTES, MAX_NOTES_BYTES, MAX_UNPACKED_ARCHIVE_BYTES, SKIPPED_NOTE_NAME } from "../lib/submission/limits.ts";
import { readTar } from "../lib/submission/tar.ts";
import { packSessionsScript } from "../workspace/ai-sessions.ts";
import { commitLogScript, gitLogScript, repoPackScript } from "../workspace/collect.ts";
import { cappedPackScript, packedSummary } from "../workspace/pack-capped.ts";
import { FileTooLargeError, readFileCapped, readWholeFileCapped } from "../workspace/read-capped.ts";
import { readNotesFrom } from "../workspace/read-notes.ts";
import { storedZip } from "./zip-helpers.ts";

const BLOCK = 512;
const BIG_TEST_TIMEOUT_MS = 60_000;

/** One tar header block; `type` "x" is a pax header whose content carries the real path. */
function header(name: string, size: number, type: string): Buffer {
  const block = Buffer.alloc(BLOCK, 0);
  block.write(name.slice(0, 100), 0, "utf8");
  block.write("0000644\0", 100, "ascii");
  block.write(size.toString(8).padStart(11, "0"), 124, "ascii");
  block.write(type, 156, "ascii");
  block.write("ustar\0", 257, "ascii");
  block.fill(0x20, 148, 156);
  block.write(`${block.reduce((total, byte) => total + byte, 0).toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return block;
}

const padded = (body: Buffer) => [body, Buffer.alloc((BLOCK - (body.length % BLOCK)) % BLOCK)];

/** A pax record "<length> path=<path>\n", its length counting itself. */
function paxRecord(path: string): Buffer {
  const rest = ` path=${path}\n`;
  let length = Buffer.byteLength(rest) + 1;
  while (String(length).length + Buffer.byteLength(rest) !== length) length = String(length).length + Buffer.byteLength(rest);
  return Buffer.from(`${length}${rest}`, "utf8");
}

/** A tar of the files; a name a ustar header cannot hold (NUL, control characters) goes in a pax record. */
function tarOf(files: readonly (readonly [string, string | Buffer])[]): Buffer {
  const blocks = files.flatMap(([name, content]) => {
    const body = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const needsPax = /[\u0000-\u001f]/u.test(name) || name.length > 100;
    const pax = needsPax ? [header("PaxHeader", paxRecord(name).length, "x"), ...padded(paxRecord(name))] : [];
    return [...pax, header(needsPax ? "placeholder" : name, body.length, "0"), ...padded(body)];
  });
  return Buffer.concat([...blocks, Buffer.alloc(2 * BLOCK)]);
}

describe("zip-slip in the download", () => {
  it("keeps every name inside the folder the reviewer unzips to", () => {
    const crafted = gzipSync(
      tarOf([
        ["repo/app/main.py", "ok"],
        ["../evil.sh", "x"],
        ["repo/../../outside.txt", "x"],
        ["/etc/cron.d/job", "x"],
        ["C:\\Windows\\System32\\evil.dll", "x"],
        ["repo\\..\\..\\up.txt", "x"],
        ["./repo/./notes.md", "x"],
        ["repo/bell\u0007name.txt", "x"],
        ["repo/nul\u0000name.txt", "x"],
      ]),
    );
    const names = readZipEntries(submissionZip(crafted)).map((entry) => entry.name);
    expect(names).toEqual(["repo/app/main.py", "etc/cron.d/job", "Windows/System32/evil.dll", "repo/notes.md", "repo/bellname.txt", "repo/nulname.txt"]);
    for (const name of names) {
      expect(name.startsWith("/")).toBe(false);
      expect(name.split("/")).not.toContain("..");
      expect(name).not.toMatch(/[\\\u0000-\u001f]|^[A-Za-z]:/u);
    }
  });

  it("drops a name that climbs out or holds nothing", () => {
    expect(safeZipPath("a/../b")).toBeNull();
    expect(safeZipPath("..\\b")).toBeNull();
    expect(safeZipPath("./")).toBeNull();
    expect(safeZipPath("D:/x/y")).toBe("x/y");
  });
});

describe("unpacking caps", () => {
  // Unpacking 64 MB three times takes a few seconds on a busy machine.
  it("stops a gzip bomb at the cap instead of unpacking it", { timeout: BIG_TEST_TIMEOUT_MS }, () => {
    const bomb = gzipSync(Buffer.alloc(MAX_UNPACKED_ARCHIVE_BYTES + BLOCK));
    expect(() => archiveEntries(bomb)).toThrow(new UnreadableArchiveError("larger than 64 MB unpacked, more than the review opens"));
    expect(() => submissionZip(bomb)).toThrow(UnreadableArchiveError);
    expect(sessionFilesOf(bomb)).toEqual({ files: [], unreadable: [expect.stringContaining("ai-sessions.tar.gz: Cannot create a Buffer larger than")] });
  });

  it("refuses a zip whose entries declare more than the cap before reading one", () => {
    const zip = storedZip([{ name: "repo/a.bin", content: "tiny" }]);
    const central = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    zip.writeUInt32LE(MAX_UNPACKED_ARCHIVE_BYTES + 1, central + 24);
    expect(() => archiveEntries(zip)).toThrow(/larger than 64 MB unpacked/u);
  });

  it("lists an AI log over 10 MB as unreadable instead of parsing it", { timeout: BIG_TEST_TIMEOUT_MS }, () => {
    const huge = Buffer.alloc(MAX_AI_LOG_BYTES + 1, "x");
    const opened = sessionFilesOf(gzipSync(tarOf([[".claude/projects/p/a.jsonl", huge], [".codex/history.jsonl", '{"session_id":"s","ts":1792968600,"text":"hi"}\n']])));
    expect(opened.files.map((file) => file.path)).toEqual([".codex/history.jsonl"]);
    expect(opened.unreadable).toEqual([".claude/projects/p/a.jsonl: larger than 10 MB, not read"]);
  });

  it("keeps a reply merged from many long parts within the record's limit, so the record still stores", () => {
    const part = (index: number) => JSON.stringify({ type: "assistant", sessionId: "s", message: { id: "same", content: [{ type: "text", text: `${index}${"y".repeat(15_000)}` }] } });
    const archive = gzipSync(tarOf([[".claude/projects/p/s.jsonl", [part(1), part(2), part(3)].join("\n")]]));
    const record = buildAiPromptsRecord("a".repeat(64), archive, new Date("2026-10-25T22:30:00.000Z"));
    expect(record.sessions[0]?.messages[0]?.text.length).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
  });

  it("lists what the pack script left out as unreadable", () => {
    const note = `Left out of this archive: 2 files larger than 10240 KB each.\n\n./.claude/projects/p/big.jsonl\n.codex/sessions/s.jsonl\n`;
    expect(sessionFilesOf(gzipSync(tarOf([[SKIPPED_NOTE_NAME, note]]))).unreadable).toEqual([
      ".claude/projects/p/big.jsonl: larger than 10 MB, not read",
      ".codex/sessions/s.jsonl: larger than 10 MB, not read",
    ]);
  });

  it("reads a session log of many lines in linear time (the old readers copied their lists per line)", () => {
    // Cheap lines, so the time is the accumulation: the old readers took minutes for these, the new ones milliseconds.
    const lines = 200_000;
    const records = Array.from({ length: lines }, () => "1").join("\n");
    const reply = Array.from({ length: lines }, (_, index) => `reply line ${index}`).join("\n");
    const start = performance.now();
    expect(jsonLines(records).records).toHaveLength(lines);
    const [session] = parseAiderChatHistory({ path: ".aider.chat.history.md", content: `# aider chat started at 2026-10-25 22:30:00\n#### hi\n${reply}` });
    expect(performance.now() - start).toBeLessThan(1_000);
    expect(session?.messages.map((item) => item.role)).toEqual(["user", "assistant"]);
  });
});

/** A sandbox whose file is `bytes`, streamed in chunks; counts the chunks it handed out. */
function streamingSandbox(bytes: Buffer, chunk: number = 64 * 1024): { readonly sandbox: Pick<Sandbox, "readFile">; readonly pulled: () => number } {
  let pulled = 0;
  const sandbox = {
    readFile: async () =>
      Readable.from(
        (function* chunks() {
          for (let at = 0; at < bytes.length; at += chunk) {
            pulled += 1;
            yield bytes.subarray(at, at + chunk);
          }
        })(),
      ),
  };
  return { sandbox, pulled: () => pulled };
}

describe("reading out of the workspace", () => {
  it("stops the download at the cap", async () => {
    const file = Buffer.alloc(10 * 64 * 1024, 1);
    const { sandbox, pulled } = streamingSandbox(file);
    const read = await readFileCapped(sandbox, "/tmp/x", 100_000);
    expect(read?.isCut).toBe(true);
    expect(read?.bytes.length).toBe(100_000);
    expect(pulled()).toBeLessThanOrEqual(3);
    await expect(readWholeFileCapped(streamingSandbox(file).sandbox, "/tmp/x", 100_000)).rejects.toThrow(FileTooLargeError);
    const whole = await readWholeFileCapped(streamingSandbox(file).sandbox, "/tmp/x", file.length);
    expect(whole?.equals(file)).toBe(true);
  });

  it("reads NOTES.md up to its cap", async () => {
    const { sandbox } = streamingSandbox(Buffer.alloc(MAX_NOTES_BYTES * 3, "a"));
    const notes = await readNotesFrom({ ...sandbox, name: "sbx" } as unknown as Sandbox, "library-loans");
    expect(notes).toHaveLength(MAX_NOTES_BYTES);
  });

  it("caps the git logs by commits and bytes", () => {
    for (const script of [gitLogScript("/vercel/sandbox/r"), commitLogScript("/vercel/sandbox/r")]) {
      expect(script).toContain("log -n 500");
      expect(script).toContain("| head -c 2097152 || true");
    }
  });

  it("packs the repo and the AI sessions with a size cap", () => {
    expect(repoPackScript("/vercel/sandbox/library-loans")).toContain("for limit in 10485760 1048576 102400; do");
    expect(repoPackScript("/vercel/sandbox/library-loans")).toContain(`'library-loans/${SKIPPED_NOTE_NAME}'`);
    expect(packSessionsScript("/vercel/sandbox/library-loans")).toContain("for limit in 10485760 1048576; do");
  });
});

describe("the capped pack script, run", () => {
  let folder = "";
  afterEach(async () => {
    if (folder !== "") await rm(folder, { recursive: true, force: true });
    folder = "";
  });

  async function repo(files: Readonly<Record<string, number>>): Promise<string> {
    folder = await mkdtemp(join(tmpdir(), "s4-pack-"));
    for (const [path, size] of Object.entries(files)) {
      await mkdir(join(folder, "parent", path, ".."), { recursive: true });
      await writeFile(join(folder, "parent", path), Buffer.alloc(size, "x"));
    }
    return folder;
  }

  function pack(root: string, limits: readonly number[], maxTarBytes: number): { readonly summary: ReturnType<typeof packedSummary> } {
    const out = join(root, "out.tar.gz");
    const script = cappedPackScript({ sources: [{ dir: join(root, "parent"), paths: ["repo"] }], out, prune: ["node_modules"], fileLimits: limits, maxTarBytes, notePath: `repo/${SKIPPED_NOTE_NAME}` });
    // COPYFILE_DISABLE: bsdtar on a Mac adds "._" metadata files otherwise; GNU tar in the workspace has none.
    return { summary: packedSummary(execFileSync("bash", ["-euo", "pipefail", "-c", script], { encoding: "utf8", env: { ...process.env, COPYFILE_DISABLE: "1" } })) };
  }

  async function opened(root: string): Promise<{ readonly files: readonly string[]; readonly note: string | null }> {
    const entries = readTar(gunzipSync(await readFile(join(root, "out.tar.gz")))).filter((entry) => entry.type === "file");
    const note = entries.find((entry) => entry.path.endsWith(SKIPPED_NOTE_NAME));
    return { files: entries.map((entry) => entry.path.replace(/^\.\//u, "")).toSorted(), note: note?.content.toString("utf8") ?? null };
  }

  it("leaves out a file over the limit, names it in a note and keeps the rest", async () => {
    const root = await repo({ "repo/app/main.py": 10, "repo/data/big.bin": 5_000, "repo/node_modules/x/index.js": 10, "repo/.git/HEAD": 5 });
    expect(pack(root, [2_000, 100], 40_000).summary).toEqual({ fileLimit: 2_000, skipped: 1 });
    const { files, note } = await opened(root);
    expect(files).toEqual(["repo/.git/HEAD", `repo/${SKIPPED_NOTE_NAME}`, "repo/app/main.py"]);
    expect(note).toContain("Left out of this archive: 1 files larger than 1 KB each");
    expect(note).toContain("repo/data/big.bin");
  });

  it("drops to the next limit when the tar is still too big, and packs only the note when nothing fits", async () => {
    // tar pads to records of 10240 bytes: all four files make three records, a.txt alone one.
    const root = await repo({ "repo/a.txt": 50, "repo/b.bin": 6_000, "repo/c.bin": 6_000, "repo/d.bin": 6_000 });
    expect(pack(root, [8_000, 100], 20_480).summary).toEqual({ fileLimit: 100, skipped: 3 });
    expect((await opened(root)).files).toEqual(["repo/SKIPPED-FILES.txt", "repo/a.txt"]);
    expect(pack(root, [8_000, 100], 1_024).summary).toEqual({ fileLimit: null, skipped: 3 });
    const { files, note } = await opened(root);
    expect(files).toEqual(["repo/SKIPPED-FILES.txt"]);
    expect(note).toContain("Nothing was packed");
  });
});
