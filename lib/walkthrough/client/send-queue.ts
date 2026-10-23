/**
 * Sends items one at a time, in order, and retries the head item until it goes through,
 * so a flaky connection delays the upload instead of losing it. A PermanentSendError
 * (the server refused the item) stops the queue: retrying would only repeat the refusal.
 */
export class PermanentSendError extends Error {
  name = "PermanentSendError";
}

export interface QueueStatus {
  readonly pending: number;
  /** The head item failed at least once and waits for its next try. */
  readonly isRetrying: boolean;
  /** Why the server refused an item; the queue has stopped. */
  readonly failure: string | null;
}

export const IDLE_STATUS: QueueStatus = { pending: 0, isRetrying: false, failure: null };
/** Waits between tries of the same item; the last one repeats. */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 2_000, 4_000, 8_000, 15_000];

export interface SendQueue<T, R> {
  /** Resolves with the send result once the item went through; rejects when the queue stopped. */
  push(item: T): Promise<R>;
  /** Fire and forget: problems show up in the status instead. */
  enqueue(item: T): void;
  /** Resolves once everything pushed so far went through; rejects when the queue stopped. */
  drained(): Promise<void>;
  /** Skips the wait before the next try. */
  retryNow(): void;
}

interface Entry<T, R> {
  readonly item: T;
  readonly resolve: (result: R) => void;
  readonly reject: (error: unknown) => void;
}

interface Waiter {
  readonly resolve: () => void;
  readonly reject: (error: unknown) => void;
}

export interface SendQueueOptions<T, R> {
  readonly send: (item: T) => Promise<R>;
  readonly onStatus?: (status: QueueStatus) => void;
  readonly retryDelaysMs?: readonly number[];
}

export function createSendQueue<T, R>({ send, onStatus, retryDelaysMs = RETRY_DELAYS_MS }: SendQueueOptions<T, R>): SendQueue<T, R> {
  let entries: readonly Entry<T, R>[] = [];
  let waiters: readonly Waiter[] = [];
  let failures = 0;
  let stopped: PermanentSendError | null = null;
  let isPumping = false;
  let wake: (() => void) | null = null;

  const report = () => onStatus?.({ pending: entries.length, isRetrying: failures > 0, failure: stopped?.message ?? null });

  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      const done = () => {
        wake = null;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, ms);
      wake = done;
    });

  function settleWaiters(): void {
    if (stopped === null && entries.length > 0) return;
    const settled = waiters;
    waiters = [];
    settled.forEach((waiter) => (stopped === null ? waiter.resolve() : waiter.reject(stopped)));
  }

  function stop(error: PermanentSendError): void {
    stopped = error;
    const dropped = entries;
    entries = [];
    dropped.forEach((entry) => entry.reject(error));
  }

  async function sendHead(head: Entry<T, R>): Promise<void> {
    try {
      const result = await send(head.item);
      entries = entries.slice(1);
      failures = 0;
      head.resolve(result);
    } catch (error: unknown) {
      if (error instanceof PermanentSendError) return stop(error);
      failures += 1;
      report();
      await pause(retryDelaysMs[Math.min(failures, retryDelaysMs.length) - 1] ?? 0);
    }
  }

  async function pump(): Promise<void> {
    if (isPumping) return;
    isPumping = true;
    while (entries.length > 0 && stopped === null) {
      await sendHead(entries[0]);
      report();
    }
    isPumping = false;
    settleWaiters();
  }

  function push(item: T): Promise<R> {
    if (stopped !== null) return Promise.reject(stopped);
    const pushed = new Promise<R>((resolve, reject) => {
      entries = [...entries, { item, resolve, reject }];
    });
    report();
    void pump();
    return pushed;
  }

  return {
    push,
    enqueue: (item) => {
      // The failure is reported through onStatus; nobody awaits this promise.
      push(item).catch(() => undefined);
    },
    drained: () => {
      if (stopped !== null) return Promise.reject(stopped);
      if (entries.length === 0) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        waiters = [...waiters, { resolve, reject }];
      });
    },
    retryNow: () => wake?.(),
  };
}
