/** The admin pages read an uploaded starter once per server instance and record version (lib/challenges/starter-files.ts). */
import { describe, expect, it } from "vitest";
import type { Challenge } from "../lib/challenges/schema.ts";
import { storedStarterFilesOf } from "../lib/challenges/starter-files.ts";
import { SAMPLE } from "./challenge.ts";
import { starterZip } from "./zip-helpers.ts";

const ZIP = starterZip("");

/** An artifact store holding one zip, counting the reads; `failFirst` makes the first read fail. */
function countingArtifacts(failFirst = false) {
  let reads = 0;
  return {
    get reads() {
      return reads;
    },
    async getStarter(): Promise<Buffer | null> {
      reads += 1;
      if (failFirst && reads === 1) throw new Error("Storage is down");
      return ZIP;
    },
  };
}

const uploaded = (id: string, version = 1): Challenge => ({ ...SAMPLE, id, version, starterArchive: { key: `starters/${id}/starter.zip`, bytes: ZIP.byteLength, root: "" } });

describe("storedStarterFilesOf", () => {
  it("reads an uploaded zip once and serves the same files after", async () => {
    const artifacts = countingArtifacts();
    const first = await storedStarterFilesOf(uploaded("cache-once"), artifacts);
    const again = await storedStarterFilesOf(uploaded("cache-once"), artifacts);
    expect(first.map((file) => file.path).toSorted()).toEqual(["README.md", "app/main.py", "pyproject.toml", "scripts/run.sh"]);
    expect(again).toBe(first);
    expect(artifacts.reads).toBe(1);
  });

  it("reads again once the record changed (a new version or a new upload)", async () => {
    const artifacts = countingArtifacts();
    await storedStarterFilesOf(uploaded("cache-version"), artifacts);
    await storedStarterFilesOf(uploaded("cache-version", 2), artifacts);
    expect(artifacts.reads).toBe(2);
  });

  it("keeps no failed read", async () => {
    const artifacts = countingArtifacts(true);
    await expect(storedStarterFilesOf(uploaded("cache-failure"), artifacts)).rejects.toThrow("Storage is down");
    expect((await storedStarterFilesOf(uploaded("cache-failure"), artifacts)).length).toBe(4);
    expect(artifacts.reads).toBe(2);
  });

  it("reads a seed's folder from disk each time, never the artifact store", async () => {
    const artifacts = countingArtifacts();
    const files = await storedStarterFilesOf(SAMPLE, artifacts);
    expect(files.some((file) => file.path === "README.md")).toBe(true);
    expect(artifacts.reads).toBe(0);
  });
});
