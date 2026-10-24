/** The zip rules of New challenge: README at the root or one folder deep, no symlinks, no absolute paths, the size cap, the slug. */
import { describe, expect, it } from "vitest";
import { checkStarterZip, freeIdFor, MAX_STARTER_ZIP_BYTES, slugOf, STARTER_ZIP_MESSAGES, StarterZipError } from "../lib/challenges/starter-zip.ts";
import { readZipEntries } from "../lib/challenges/zip.ts";
import { starterZip, storedZip } from "./zip-helpers.ts";

const paths = (zip: Buffer) => checkStarterZip(zip).files.map((file) => file.path).toSorted();

describe("the zip reader", () => {
  it("lists entries with their mode, directories and symlinks told apart", () => {
    const zip = storedZip([{ name: "a/", content: "" }, { name: "a/x.txt", content: "x" }, { name: "a/link", content: "x.txt", mode: 0o120777 }, { name: "a/run.sh", content: "#!", mode: 0o755 }]);
    const entries = readZipEntries(zip);
    expect(entries.map((entry) => [entry.name, entry.isDirectory, entry.isSymlink, entry.mode])).toEqual([
      ["a/", true, false, 0o644],
      ["a/x.txt", false, false, 0o644],
      ["a/link", false, true, 0o777],
      ["a/run.sh", false, false, 0o755],
    ]);
    expect(entries[1]?.read().toString()).toBe("x");
  });

  it("refuses what is not a zip", () => {
    expect(() => readZipEntries(Buffer.from("hello"))).toThrow(/not a zip/);
    expect(() => checkStarterZip(Buffer.from("PK\u0003\u0004 not really a zip file at all"))).toThrow(STARTER_ZIP_MESSAGES.notZip);
  });
});

describe("the starter zip check", () => {
  it("takes a README at the root or one folder deep, stripping the folder, and keeps the modes", () => {
    expect(checkStarterZip(starterZip("")).root).toBe("");
    const checked = checkStarterZip(starterZip("my-challenge"));
    expect(checked.root).toBe("my-challenge/");
    expect(checked.folderName).toBe("my-challenge");
    expect(checked.files.map((file) => file.path).toSorted()).toEqual(["README.md", "app/main.py", "pyproject.toml", "scripts/run.sh"]);
    expect(checked.files.find((file) => file.path === "scripts/run.sh")?.mode).toBe(0o755);
    expect(checked.files.find((file) => file.path === "README.md")?.content.toString()).toMatch(/Your task/);
  });

  it("refuses a zip without a README at the root or one folder deep", () => {
    expect(() => checkStarterZip(storedZip([{ name: "a/b/README.md", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.noReadme);
    expect(() => checkStarterZip(storedZip([{ name: "a/README.md", content: "x" }, { name: "b/x.txt", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.noReadme);
    expect(() => checkStarterZip(storedZip([{ name: "notes.txt", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.noReadme);
  });

  it("refuses symlinks, absolute paths and paths that leave the folder", () => {
    expect(() => checkStarterZip(storedZip([{ name: "README.md", content: "x" }, { name: "link", content: "README.md", mode: 0o120777 }]))).toThrow(STARTER_ZIP_MESSAGES.symlink("link"));
    expect(() => checkStarterZip(storedZip([{ name: "/etc/passwd", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.absolute("/etc/passwd"));
    expect(() => checkStarterZip(storedZip([{ name: "C:\\x.txt", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.absolute("C:/x.txt"));
    expect(() => checkStarterZip(storedZip([{ name: "a/../x.txt", content: "x" }]))).toThrow(STARTER_ZIP_MESSAGES.outside("a/../x.txt"));
    expect(() => checkStarterZip(Buffer.alloc(MAX_STARTER_ZIP_BYTES + 1))).toThrow(STARTER_ZIP_MESSAGES.tooBig);
    expect(() => checkStarterZip(storedZip([{ name: "__MACOSX/._x", content: "x" }]))).toThrow(StarterZipError);
  });

  it("leaves macOS and git clutter out", () => {
    const zip = storedZip([
      { name: "c/README.md", content: "x" },
      { name: "__MACOSX/c/._README.md", content: "x" },
      { name: "c/.DS_Store", content: "x" },
      { name: "c/.git/HEAD", content: "x" },
      { name: "c/__pycache__/a.pyc", content: "x" },
      { name: "c/.github/workflows/ci.yml", content: "x" },
    ]);
    expect(paths(zip)).toEqual([".github/workflows/ci.yml", "README.md"]);
  });
});

describe("the challenge id of an upload", () => {
  it("slugs the folder or file name", () => {
    expect(slugOf("My Challenge (v2).zip")).toBe("my-challenge-v2");
    expect(slugOf("library-loans")).toBe("library-loans");
    expect(slugOf("2026 take home")).toBe("c-2026-take-home");
    expect(slugOf("!!!")).toBe("challenge");
    expect(slugOf("a".repeat(60)).length).toBeLessThanOrEqual(35);
  });

  it("adds a short suffix only when the slug is taken", () => {
    expect(freeIdFor("library-loans", () => false)).toBe("library-loans");
    const taken = new Set(["library-loans", "library-loans-ab12"]);
    const suffixes = ["ab12", "cd34"];
    expect(freeIdFor("library-loans", (id) => taken.has(id), () => suffixes.shift() ?? "zz99")).toBe("library-loans-cd34");
  });
});
