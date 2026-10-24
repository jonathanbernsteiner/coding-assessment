import { SAMPLE } from "./challenge.ts";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildInvite } from "../lib/invite/new-invite.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { ARTIFACT_NAMES } from "../lib/storage/artifact-store.ts";
import { InviteExistsError } from "../lib/storage/invite-repository.ts";
import { createLocalStores, type Stores } from "../lib/storage/stores.ts";
import { START } from "./helpers.ts";

let dataDir = "";
let stores: Stores;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "assessment-storage-"));
  stores = createLocalStores(dataDir);
});
afterEach(() => rm(dataDir, { recursive: true, force: true }));

const newInvite = (): Invite => buildInvite({ name: "Ada", email: "ada@example.com", challengeId: "library-loans" }, SAMPLE, START);
const bumped = (invite: Invite): Invite => ({ ...invite, version: invite.version + 1 });

describe("JSON file invite repository", () => {
  it("stores and finds an invite by token", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    expect(await stores.invites.findByToken(invite.token)).toEqual(invite);
    expect(await stores.invites.findByToken("0".repeat(64))).toBeNull();
  });

  it("refuses a second invite with the same token", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    await expect(stores.invites.create(invite)).rejects.toBeInstanceOf(InviteExistsError);
  });

  it("saves only on the expected version", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    expect(await stores.invites.save(bumped(invite), invite.version + 5)).toBe(false);
    expect(await stores.invites.save(bumped(invite), invite.version)).toBe(true);
    expect((await stores.invites.findByToken(invite.token))?.version).toBe(1);
  });

  it("lets exactly one of two concurrent saves win", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    const results = await Promise.all([
      stores.invites.save({ ...bumped(invite), name: "First" }, invite.version),
      stores.invites.save({ ...bumped(invite), name: "Second" }, invite.version),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("lists invites by status", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    expect(await stores.invites.listByStatus(["invited"])).toHaveLength(1);
    expect(await stores.invites.listByStatus(["active"])).toHaveLength(0);
  });

  it("skips an unreadable file when listing, so one bad invite cannot stop the sweep", async () => {
    await stores.invites.create(newInvite());
    await writeFile(join(dataDir, "invites", `${"b".repeat(64)}.json`), "{ not json");
    expect(await stores.invites.listByStatus(["invited"])).toHaveLength(1);
  });

  it("lists the invites of one email, exactly as stored", async () => {
    const [first, second] = [newInvite(), newInvite()];
    const other = buildInvite({ name: "Grace", email: "grace@example.com", challengeId: "library-loans" }, SAMPLE, START);
    await Promise.all([first, second, other].map((invite) => stores.invites.create(invite)));
    const found = await stores.invites.listByEmail("ada@example.com");
    expect(found.map((invite) => invite.token).sort()).toEqual([first.token, second.token].sort());
    expect(await stores.invites.listByEmail("nobody@example.com")).toEqual([]);
  });

  it("reads invite files written before the company side existed, with its fields empty", async () => {
    const invite = newInvite();
    const { emailedAt, extension, removedAt, ...older } = invite;
    expect([emailedAt, extension, removedAt]).toEqual([null, null, null]);
    await mkdir(join(dataDir, "invites"), { recursive: true });
    await writeFile(join(dataDir, "invites", `${invite.token}.json`), JSON.stringify(older));
    expect(await stores.invites.findByToken(invite.token)).toEqual(invite);
  });

  it("lists nothing before the first invite exists", async () => {
    expect(await stores.invites.listByStatus(["active"])).toEqual([]);
  });

  it("breaks a lock left behind by a crashed process", async () => {
    const invite = newInvite();
    await stores.invites.create(invite);
    const lockPath = join(dataDir, "invites", `${invite.token}.json.lock`);
    await mkdir(join(dataDir, "invites"), { recursive: true });
    await writeFile(lockPath, "");
    const longAgo = new Date(Date.now() - 60_000);
    await utimes(lockPath, longAgo, longAgo);
    expect(await stores.invites.save(bumped(invite), invite.version)).toBe(true);
  });

  it("refuses tokens that could escape the folder", async () => {
    await expect(stores.invites.findByToken("../../etc/passwd")).rejects.toThrow(/64 hex/);
  });
});

describe("local artifact store", () => {
  it("puts and gets a submission file", async () => {
    const token = "a".repeat(64);
    const ref = await stores.artifacts.put(token, ARTIFACT_NAMES.notes, Buffer.from("# Notes"));
    expect(ref).toEqual({ key: `${token}/NOTES.md`, bytes: 7 });
    expect((await stores.artifacts.get(ref.key))?.toString()).toBe("# Notes");
    expect(await stores.artifacts.get(`${token}/repo.tar.gz`)).toBeNull();
  });

  it("refuses keys outside the submission folder", async () => {
    await expect(stores.artifacts.get("../secrets/NOTES.md")).rejects.toThrow(/Not a submission artifact key/);
    await expect(stores.artifacts.get(`${"a".repeat(64)}/other.txt`)).rejects.toThrow(/Not a submission artifact key/);
  });
});

describe("local recording store", () => {
  const token = "c".repeat(64);

  it("lists nothing before the first chunk and after a delete", async () => {
    expect(await stores.recordings.listChunks(token)).toEqual([]);
    await stores.recordings.putChunk(token, { take: 2, track: "screen", seq: 10 }, Buffer.from("b"));
    await stores.recordings.putChunk(token, { take: 2, track: "screen", seq: 9 }, Buffer.from("a"));
    await stores.recordings.putChunk(token, { take: 1, track: "camera", seq: 0 }, Buffer.from("c"));
    expect((await stores.recordings.listChunks(token)).map(({ take, seq }) => `${take}:${seq}`)).toEqual(["1:0", "2:9", "2:10"]);
    await stores.recordings.deleteRecording(token);
    expect(await stores.recordings.listChunks(token)).toEqual([]);
    await stores.recordings.deleteRecording(token);
  });

  it("refuses tokens and chunk numbers that could escape the folder", async () => {
    await expect(stores.recordings.listChunks("../x")).rejects.toThrow(/64 hex/);
    const bad = { take: 1, track: "../../x", seq: 0 } as unknown as Parameters<typeof stores.recordings.getChunk>[1];
    await expect(stores.recordings.getChunk(token, bad)).rejects.toThrow();
  });
});
