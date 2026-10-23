/** Submission files, recording chunks and clips in a real private bucket, plus signed playback URLs. */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ARTIFACT_NAMES } from "../../lib/storage/artifact-store.ts";
import { newToken, testStores } from "./context.ts";

const HTTP_PARTIAL = 206;
const HTTP_BAD_REQUEST = 400;
const CLIP = Buffer.from("0123456789abcdefghij");

describe("Supabase file stores", () => {
  let dir = "";
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "supabase-files-"));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("stores and reads submission files; unknown ones are null, foreign keys refused", async () => {
    const { artifacts } = testStores();
    const token = newToken();
    const ref = await artifacts.put(token, ARTIFACT_NAMES.tarball, Buffer.from("tar bytes"));
    expect(ref).toEqual({ key: `${token}/${ARTIFACT_NAMES.tarball}`, bytes: 9 });
    expect((await artifacts.get(ref.key))?.toString()).toBe("tar bytes");
    expect(await artifacts.get(`${token}/${ARTIFACT_NAMES.notes}`)).toBeNull();
    await expect(artifacts.get(`${token}/../../etc/passwd`)).rejects.toThrow(/Not a submission artifact key/);
  });

  it("keeps recording chunks per take and track in order, replaces resent ones and deletes them all", async () => {
    const { recordings } = testStores();
    const token = newToken();
    const put = (take: number, track: "screen" | "camera", seq: number, text: string) => recordings.putChunk(token, { take, track, seq }, Buffer.from(text));
    await Promise.all([put(2, "screen", 0, "s2-0"), put(1, "screen", 1, "s1-1"), put(1, "camera", 0, "c1-0"), put(1, "screen", 0, "old")]);
    await put(1, "screen", 0, "s1-0 resent");
    const listed = await recordings.listChunks(token);
    expect(listed.map(({ take, track, seq, bytes }) => [take, track, seq, bytes])).toEqual([
      [1, "camera", 0, 4],
      [1, "screen", 0, 11],
      [1, "screen", 1, 4],
      [2, "screen", 0, 4],
    ]);
    expect((await recordings.getChunk(token, { take: 1, track: "screen", seq: 0 }))?.toString()).toBe("s1-0 resent");
    expect(await recordings.getChunk(token, { take: 3, track: "screen", seq: 0 })).toBeNull();
    await recordings.deleteRecording(token);
    expect(await recordings.listChunks(token)).toEqual([]);
  });

  it("hands out short-lived signed URLs that play byte ranges, and nothing for missing clips", async () => {
    const { media } = testStores();
    const token = newToken();
    const source = join(dir, "clip.mp4");
    await writeFile(source, CLIP);
    const ref = await media.putFile(token, "q1-screen.mp4", source);
    expect(await media.size(ref.key)).toBe(CLIP.byteLength);
    expect(await media.read(ref.key)).toEqual(CLIP);

    const url = await media.playbackUrl(ref.key, 60);
    if (url === null) throw new Error("No signed URL");
    expect(new URL(url).searchParams.get("token")).not.toBeNull();
    const ranged = await fetch(url, { headers: { Range: "bytes=2-5" } });
    expect(ranged.status).toBe(HTTP_PARTIAL);
    expect(Buffer.from(await ranged.arrayBuffer()).toString()).toBe("2345");
    // Without the signature the private bucket answers nothing, not even through the public path.
    const publicPath = (url.split("?")[0] ?? "").replace("/object/sign/", "/object/public/");
    expect((await fetch(publicPath)).status).toBeGreaterThanOrEqual(HTTP_BAD_REQUEST);

    expect(await media.playbackUrl(`${token}/q2-screen.mp4`, 60)).toBeNull();
    expect(await media.size(`${token}/q2-screen.mp4`)).toBeNull();
    await media.deleteAll(token);
    // Deleted means unreadable and unsignable. (A URL fetched before the delete may be served from
    // the CDN until its invalidation lands, about a minute; nobody holds one past retention.)
    expect(await media.read(ref.key)).toBeNull();
    expect(await media.playbackUrl(ref.key, 60)).toBeNull();
  });
});
