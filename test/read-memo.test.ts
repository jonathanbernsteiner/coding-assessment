/** The request-scoped read memo (lib/storage/read-memo.ts): one storage read per distinct read, forgotten on every write. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SAMPLE } from "./challenge.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import { ALL_INVITE_STATUSES } from "../lib/invite/stage.ts";
import { UnknownChallengeError } from "../lib/challenges/registry.ts";
import { createReadMemo, withReadMemo } from "../lib/storage/read-memo.ts";
import { createLocalStores, type Stores } from "../lib/storage/stores.ts";
import { START } from "./helpers.ts";

let dataDir = "";
let inner: Stores;
let calls: Record<string, number>;

/** Counts every call of the inner stores' invite and challenge methods. */
function counting(stores: Stores): Stores {
  const count = <T extends object>(name: string, target: T): T =>
    new Proxy(target, {
      get(object, property) {
        const value = Reflect.get(object, property);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          const key = `${name}.${String(property)}`;
          calls = { ...calls, [key]: (calls[key] ?? 0) + 1 };
          return Reflect.apply(value, object, args);
        };
      },
    });
  return { ...stores, invites: count("invites", stores.invites), challenges: count("challenges", stores.challenges), roles: count("roles", stores.roles) };
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "read-memo-"));
  calls = {};
  inner = counting(createLocalStores(dataDir));
});
afterEach(() => rm(dataDir, { recursive: true, force: true }));

const newInvite = (email: string) => buildInvite({ name: "Ada", email, challengeId: "library-loans" }, SAMPLE, START);

describe("withReadMemo", () => {
  it("reads each distinct list once and serves repeats from memory", async () => {
    const stores = withReadMemo(inner);
    await stores.invites.create(newInvite("ada@example.com"));
    const first = await stores.invites.listByStatus(ALL_INVITE_STATUSES);
    const again = await stores.invites.listByStatus(ALL_INVITE_STATUSES);
    const other = await stores.invites.listByStatus(["invited"]);
    expect(again).toBe(first);
    expect(other).toHaveLength(1);
    expect(calls["invites.listByStatus"]).toBe(2);
  });

  it("forgets what it read when something is written, so the next read sees the write", async () => {
    const stores = withReadMemo(inner);
    expect(await stores.invites.listByStatus(["invited"])).toHaveLength(0);
    await stores.invites.create(newInvite("ada@example.com"));
    expect(await stores.invites.listByStatus(["invited"])).toHaveLength(1);
    const stored = await stores.invites.findByToken((await stores.invites.listByStatus(["invited"]))[0]!.token);
    expect(stored?.name).toBe("Ada");
    await stores.invites.save({ ...stored!, name: "Grace", version: stored!.version + 1 }, stored!.version);
    expect((await stores.invites.findByToken(stored!.token))?.name).toBe("Grace");
    expect(calls["invites.listByStatus"]).toBe(2);
    expect(calls["invites.findByToken"]).toBe(2);
  });

  it("shares one memory between instances when told to: a write through one is seen by the other", async () => {
    const memo = createReadMemo();
    const reader = withReadMemo(inner, memo);
    const writer = withReadMemo(inner, memo);
    expect(await reader.invites.listByStatus(["invited"])).toHaveLength(0);
    await writer.invites.create(newInvite("ada@example.com"));
    expect(await reader.invites.listByStatus(["invited"])).toHaveLength(1);
    expect(calls["invites.listByStatus"]).toBe(2);
  });

  it("does not remember a failed read", async () => {
    let failures = 0;
    const failing: Stores = { ...inner, transcripts: { ...inner.transcripts, list: async () => { failures += 1; if (failures === 1) throw new Error("storage hiccup"); return []; } } };
    const stores = withReadMemo(failing);
    await expect(stores.transcripts.list()).rejects.toThrow("storage hiccup");
    expect(await stores.transcripts.list()).toEqual([]);
    expect(failures).toBe(2);
  });

  it("answers challenges.get, find and roles.find from the one memoised list", async () => {
    const stores = withReadMemo(inner);
    expect((await stores.challenges.get("library-loans")).id).toBe("library-loans");
    expect(await stores.challenges.find("library-loans")).not.toBeNull();
    expect(await stores.challenges.find("nope")).toBeNull();
    await expect(stores.challenges.get("nope")).rejects.toBeInstanceOf(UnknownChallengeError);
    expect(await stores.challenges.list()).toHaveLength(1);
    expect(calls["challenges.list"]).toBe(1);
    expect(calls["challenges.get"]).toBeUndefined();
    const roles = await stores.roles.list();
    expect(await stores.roles.find(roles[0]!.id)).toEqual(roles[0]);
    expect((await stores.roles.get(roles[0]!.id)).id).toBe(roles[0]!.id);
    expect(calls["roles.list"]).toBe(1);
  });
});
