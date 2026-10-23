import { describe, expect, it } from "vitest";
import { createSendQueue, PermanentSendError, type QueueStatus } from "../lib/walkthrough/client/send-queue.ts";

const FAST_RETRIES = [5, 10];

/** A send that fails the first `failures` calls for an item, then echoes it. */
function flakySend(failures: Readonly<Record<string, number>>) {
  const calls: string[] = [];
  const send = async (item: string) => {
    calls.push(item);
    const seen = calls.filter((call) => call === item).length;
    if (seen <= (failures[item] ?? 0)) throw new Error("network down");
    return `sent ${item}`;
  };
  return { send, calls };
}

describe("send queue", () => {
  it("sends in order and retries the head until it goes through", async () => {
    const { send, calls } = flakySend({ b: 2 });
    const statuses: QueueStatus[] = [];
    const queue = createSendQueue({ send, retryDelaysMs: FAST_RETRIES, onStatus: (status) => statuses.push(status) });

    const results = await Promise.all(["a", "b", "c"].map((item) => queue.push(item)));
    expect(results).toEqual(["sent a", "sent b", "sent c"]);
    expect(calls).toEqual(["a", "b", "b", "b", "c"]);
    expect(statuses.some((status) => status.isRetrying)).toBe(true);
    expect(statuses.at(-1)).toEqual({ pending: 0, isRetrying: false, failure: null });
    await expect(queue.drained()).resolves.toBeUndefined();
  });

  it("waits for everything pushed so far when drained", async () => {
    const { send, calls } = flakySend({ a: 1 });
    const queue = createSendQueue({ send, retryDelaysMs: FAST_RETRIES });
    queue.enqueue("a");
    queue.enqueue("b");
    await queue.drained();
    expect(calls).toEqual(["a", "a", "b"]);
  });

  it("skips the wait on retryNow", async () => {
    const { send } = flakySend({ a: 1 });
    const queue = createSendQueue({ send, retryDelaysMs: [60_000] });
    const pushed = queue.push("a");
    await new Promise((resolve) => setTimeout(resolve, 5));
    queue.retryNow();
    await expect(pushed).resolves.toBe("sent a");
  });

  it("stops for good when the server refuses an item", async () => {
    const send = async (item: string) => {
      if (item === "bad") throw new PermanentSendError("out of sync");
      return item;
    };
    const statuses: QueueStatus[] = [];
    const queue = createSendQueue({ send, retryDelaysMs: FAST_RETRIES, onStatus: (status) => statuses.push(status) });
    const bad = queue.push("bad");
    const after = queue.push("after");
    await expect(bad).rejects.toThrow("out of sync");
    await expect(after).rejects.toThrow("out of sync");
    await expect(queue.push("later")).rejects.toBeInstanceOf(PermanentSendError);
    await expect(queue.drained()).rejects.toBeInstanceOf(PermanentSendError);
    expect(statuses.at(-1)?.failure).toBe("out of sync");
  });
});
